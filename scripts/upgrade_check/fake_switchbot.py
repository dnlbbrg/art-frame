"""A local stand-in for the SwitchBot OpenAPI for scripts/upgrade-check.sh, run inside the HA image.

    python3 fake_switchbot.py certs <dir>    write ca.pem, bundle.pem, server.pem and server.key
    python3 fake_switchbot.py serve <dir>    answer https://api.switch-bot.com/v1.1 on port 443

It serves only what the integration calls: the device list, a frame's status and a frame's commands.
The request signature is checked like the real cloud does; every request is appended to
<dir>/requests.jsonl so the script can prove the integration talked to this server and nowhere else.
Fake credentials only: nothing here is a real token, secret or serial.
"""

from __future__ import annotations

import base64
from datetime import UTC, datetime, timedelta
import hashlib
import hmac
import json
from pathlib import Path
import ssl
import sys

from aiohttp import web
import certifi
from cryptography import x509
from cryptography.hazmat.primitives import hashes, serialization
from cryptography.hazmat.primitives.asymmetric import ec
from cryptography.x509.oid import NameOID

HOST = "api.switch-bot.com"
TOKEN = "fake-token-for-the-upgrade-check"
SECRET = "fake-secret-for-the-upgrade-check"
DEVICES = [
    {"deviceId": "AA0000000001", "deviceName": "Gen 1 Office", "deviceType": "AI Art Frame"},
    {"deviceId": "AA0000000003", "deviceName": "Gen 2 Living Room", "deviceType": "AI Art Frame 2"},
    {"deviceId": "AA0000000005", "deviceName": "Gen 2 Hallway", "deviceType": "AI Art Frame 2"},
]


def _name(common_name: str) -> x509.Name:
    return x509.Name([x509.NameAttribute(NameOID.COMMON_NAME, common_name)])


def _certificate(
    subject: str,
    issuer: x509.Name,
    key: ec.EllipticCurvePrivateKey,
    signer: ec.EllipticCurvePrivateKey,
    *,
    ca: bool,
) -> x509.Certificate:
    now = datetime.now(UTC)
    builder = (
        x509.CertificateBuilder()
        .subject_name(_name(subject))
        .issuer_name(issuer)
        .public_key(key.public_key())
        .serial_number(x509.random_serial_number())
        .not_valid_before(now - timedelta(days=1))
        .not_valid_after(now + timedelta(days=30))
        .add_extension(x509.BasicConstraints(ca=ca, path_length=None), critical=True)
        .add_extension(x509.SubjectKeyIdentifier.from_public_key(key.public_key()), critical=False)
        .add_extension(
            x509.AuthorityKeyIdentifier.from_issuer_public_key(signer.public_key()), critical=False
        )
    )
    if ca:
        usage = x509.KeyUsage(
            digital_signature=True,
            key_cert_sign=True,
            crl_sign=True,
            content_commitment=False,
            key_encipherment=False,
            data_encipherment=False,
            key_agreement=False,
            encipher_only=False,
            decipher_only=False,
        )
    else:
        usage = x509.KeyUsage(
            digital_signature=True,
            key_cert_sign=False,
            crl_sign=False,
            content_commitment=False,
            key_encipherment=False,
            data_encipherment=False,
            key_agreement=False,
            encipher_only=False,
            decipher_only=False,
        )
        builder = builder.add_extension(
            x509.SubjectAlternativeName([x509.DNSName(HOST)]), critical=False
        )
        builder = builder.add_extension(
            x509.ExtendedKeyUsage([x509.oid.ExtendedKeyUsageOID.SERVER_AUTH]), critical=False
        )
    return builder.add_extension(usage, critical=True).sign(signer, hashes.SHA256())


def make_certs(out: Path) -> None:
    """Write a throwaway CA, a certificate for the API host and a CA bundle for Home Assistant."""
    ca_key, key = ec.generate_private_key(ec.SECP256R1()), ec.generate_private_key(ec.SECP256R1())
    ca = _certificate("Upgrade check CA", _name("Upgrade check CA"), ca_key, ca_key, ca=True)
    leaf = _certificate(HOST, ca.subject, key, ca_key, ca=False)
    pem = serialization.Encoding.PEM
    ca_pem = ca.public_bytes(pem)
    (out / "ca.pem").write_bytes(ca_pem)
    # Home Assistant trusts REQUESTS_CA_BUNDLE instead of its own list: keep the public CAs too.
    (out / "bundle.pem").write_bytes(Path(certifi.where()).read_bytes() + b"\n" + ca_pem)
    (out / "server.pem").write_bytes(leaf.public_bytes(pem) + ca_pem)
    (out / "server.key").write_bytes(
        key.private_bytes(pem, serialization.PrivateFormat.PKCS8, serialization.NoEncryption())
    )


def _signature_ok(request: web.Request) -> bool:
    headers = request.headers
    expected = hmac.new(
        SECRET.encode(),
        "".join(headers.get(key, "") for key in ("Authorization", "t", "nonce")).encode(),
        hashlib.sha256,
    ).digest()
    return headers.get("Authorization") == TOKEN and hmac.compare_digest(
        base64.b64encode(expected).decode(), headers.get("sign", "")
    )


def _reply(body: dict[str, object] | None = None) -> web.Response:
    return web.json_response({"statusCode": 100, "body": body or {}, "message": "success"})


def make_app(log: Path) -> web.Application:
    """Return the fake API; each request line in ``log`` holds method, path and the verdict."""

    @web.middleware
    async def record(request: web.Request, handler):  # type: ignore[no-untyped-def]
        if not _signature_ok(request):
            verdict, response = "bad signature", web.Response(status=401)
        else:
            try:
                response = await handler(request)
                verdict = "ok"
            except web.HTTPNotFound:
                verdict, response = "unknown endpoint", web.Response(status=404)
        with log.open("a") as handle:
            handle.write(json.dumps({"m": request.method, "p": request.path, "v": verdict}) + "\n")
        return response

    async def devices(_: web.Request) -> web.Response:
        return _reply({"deviceList": DEVICES, "infraredRemoteList": []})

    async def status(request: web.Request) -> web.Response:
        device = next((d for d in DEVICES if d["deviceId"] == request.match_info["id"]), None)
        if device is None:
            raise web.HTTPNotFound
        return _reply(
            {
                "deviceId": device["deviceId"],
                "deviceType": device["deviceType"],
                "version": "V0.7-1.4",
                "battery": 80,
                "onlineStatus": "online",
                "displayMode": 0,
            }
        )

    async def command(_: web.Request) -> web.Response:
        return _reply()

    app = web.Application(middlewares=[record])
    app.add_routes(
        [
            web.get("/v1.1/devices", devices),
            web.get("/v1.1/devices/{id}/status", status),
            web.post("/v1.1/devices/{id}/commands", command),
        ]
    )
    return app


def serve(folder: Path) -> None:
    """Serve https on port 443 until the container stops."""
    context = ssl.SSLContext(ssl.PROTOCOL_TLS_SERVER)
    context.load_cert_chain(folder / "server.pem", folder / "server.key")
    web.run_app(make_app(folder / "requests.jsonl"), port=443, ssl_context=context, print=None)


if __name__ == "__main__":
    command_name, directory = sys.argv[1], Path(sys.argv[2])
    {"certs": make_certs, "serve": serve}[command_name](directory)
