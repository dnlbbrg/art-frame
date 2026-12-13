import { transform } from "esbuild";
import type { Plugin } from "vite";

/**
 * Drops the whitespace of every emitted chunk. Vite's lib mode keeps it in ES output on purpose (it keeps
 * pure annotations for a library that someone bundles again), but this bundle is loaded as is by Home Assistant,
 * so indentation and line breaks are only weight. Identifiers and syntax are already minified by Vite.
 */
export function minifyChunkWhitespace(): Plugin {
  return {
    name: "artframe-minify-chunk-whitespace",
    apply: "build",
    renderChunk: {
      order: "post",
      async handler(code, chunk) {
        const out = await transform(code, { sourcefile: chunk.fileName, loader: "js", format: "esm", target: "es2022", minifyWhitespace: true, legalComments: "none" });
        return { code: out.code, map: null };
      },
    },
  };
}
