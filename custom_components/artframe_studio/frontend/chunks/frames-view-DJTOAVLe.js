import{B as W,Bt as E,Dt as K,Et as T,Gt as c,Ht as g,Lt as lt,Mt as a,St as fe,Tt as j,U as dt,Ut as w,Vt as Q,X as re,Xt as C,Yt as oe,_ as ke,at as P,ct,g as ft,lt as _e,nt as ne,ot as M,q as Se,qt as r,rt as We,s as ht,st as $,tt as xe,xt as de,y as h,z as N}from"./roving-CDtp-KsG.js";import{t as ee}from"./repeat-C6e9QD47.js";import{n as je,r as pt}from"./strings-C1PXdiZp.js";import{Dt as le,Et as Xe,Tt as L,f as q,ft as Ye,jt as Ie,kt as mt,m as Ve,u as U}from"./directive-helpers-B92KDYRy.js";import{n as Qe}from"./nav-D059oPIz.js";import{a as ut,i as vt,n as gt,r as bt,t as wt}from"./af-drag-ghost-CzcJwPpT.js";import"./af-empty-CzqqFNiM.js";import"./af-frame-D94uLWGz.js";import"./af-page-header-DI98HNxX.js";import{f as X,n as Oe}from"./delivery-DySirKqh.js";import{t as Ge}from"./ticker-X9zXtBvB.js";import{m as yt,n as $t}from"./sleep-logic-cQxfjO9a.js";import"./af-confirm-Ch9VQjdX.js";import"./af-disclosure-DAwezUIA.js";import{t as xt}from"./activity-row-BdF5RFc-.js";import{H as kt,K as _t}from"./logic-DeYFT3ox.js";import"./af-notice-BFB_MJ5D.js";import"./af-segmented-yp6As380.js";import{n as At}from"./af-ticket-CJz2Qfpk.js";import{i as St,t as It}from"./describe-BCnS87vj.js";import{a as Ot,c as Ft,d as Tt,f as Fe,h as Ct,i as G,l as Je,m as Rt,n as Te,o as Ce,p as Et,r as Pt,s as Mt,t as ue,u as he}from"./frame-unit-Btn4QjuM.js";import"./af-progress-line-Dqt149k5.js";import"./af-skeleton-C9kvE_cY.js";import{_ as Re,a as te,b as Dt,f as qt,g as zt,h as Lt,l as Nt,m as D,n as Bt,o as Kt,p as Ht,r as Ut,t as Wt,u as jt,v as Xt,y as Y}from"./logic-BLB5z4q-.js";import{n as ie,r as Ae,t as Yt}from"./ui-Dwz45kQf.js";import{n as Vt,r as Qt,t as Gt}from"./frame-picker-q3WFY2cq.js";import{C as Jt,_ as Zt,a as ea,c as ta,d as aa,f as ce,g as sa,i as ia,l as ra,m as oa,n as Ze,o as be,p as na,r as la,s as da,t as ca,u as Ee,v as fa}from"./shows-logic-BN5YuI-5.js";import"./budget-meter-PiFNKY7_.js";import{f as et,g as Pe,m as ha,o as pa,r as tt}from"./strings-CJejf8Mk.js";import{n as Me,r as ma,t as ua}from"./frame-physical-ZKcPh7wK.js";import{n as va,r as ga,t as ba}from"./chrome-Bw_0xRXA.js";import"./strings-BkdNaDM1.js";import"./af-filter-register-AHO6tB1l.js";var De=864e5,we=1e3,qe=160,ye=10,pe=class extends P{constructor(...e){super(...e),this.reply=null,this.now=0}static{this.styles=[M,C`:host{display: block;min-width: 0;--_gutter: var(--af-space-10);}.chart{position: relative;margin: var(--af-space-8) 0 calc(var(--af-space-12) + var(--af-info-flow)) var(--_gutter);height: var(--af-chart-h);font: var(--af-type-tick);color: var(--af-text-2);font-variant-numeric: tabular-nums;}svg{display: block;width: 100%;height: 100%;overflow: visible;fill: none;}path{vector-effect: non-scaling-stroke;}.grid{stroke: var(--af-line);stroke-width: var(--af-line-w);}.now{stroke: var(--af-text-2);stroke-width: var(--af-line-w);}.rise{stroke: var(--af-line-strong);stroke-width: var(--af-line-w);stroke-dasharray: var(--af-space-0) var(--af-space-1);}.fan{stroke: var(--af-text-2);stroke-width: var(--af-line-w);stroke-dasharray: var(--af-space-0) var(--af-space-1);}.mid{stroke: var(--af-text);stroke-width: var(--af-line-w);stroke-dasharray: var(--af-space-2) var(--af-space-1);}.hist{stroke: var(--af-text);stroke-width: var(--af-rule-w);stroke-linejoin: round;}.yl{position: absolute;right: 100%;padding-right: var(--af-space-2);top: calc(var(--_y) * 100%);translate: 0 -50%;white-space: nowrap;}.xl{position: absolute;top: calc(100% + var(--af-space-1));left: calc(var(--_x) * 100%);translate: -50% 0;white-space: nowrap;}.xl.l{translate: 0 0;}.xl.r{translate: -100% 0;}.xl.today{color: var(--af-text);}.mk{position: absolute;top: 0;left: calc(var(--_x) * 100%);translate: -50% -100%;white-space: nowrap;}.basis{position: absolute;top: calc(100% + var(--af-space-6));left: calc(var(--_x) * 100%);width: calc(var(--_w) * 100%);border-top: var(--af-border-strong);text-align: center;}.basis span{display: block;padding-top: var(--af-space-1);white-space: nowrap;}`]}render(){const e=this.reply?.runtime,t=this.reply?.history??[];if(!e||t.length===0||e.level===null||e.low===null||e.status!=="estimate"&&e.status!=="lower_bound")return c;const s=e.status==="estimate"&&!e.capped&&e.high!==null,i=k=>(Date.parse(k)-this.now)/De,o=t.map(([k,ge])=>[i(ge),k]),l=o[0][0],d=s?e.high:e.low,f=Math.max(d,-l*.5)*1.08,p=k=>(k-l)/(f-l)*we,u=k=>ye+(1-k/100)*140;let m=`M${p(o[0][0]).toFixed(1)} ${u(o[0][1]).toFixed(1)}`;for(const[k,ge]of o.slice(1))m+=`H${p(k).toFixed(1)}V${u(ge).toFixed(1)}`;m+=`H${p(0).toFixed(1)}`;const v=(s?[e.low,e.high]:[e.low]).map(k=>oe`<path class="fan" d="M${p(0)} ${u(e.level)}L${p(k)} ${u(0)}"></path>`),y=s&&e.days!==null?oe`<path class="mid" d="M${p(0)} ${u(e.level)}L${p(e.days)} ${u(0)}"></path>`:c,b=k=>(k-l)/(f-l),S=e.charged_at?i(e.charged_at):null,z=S!==null&&S>l&&b(0)-b(S)>.12,R=s&&e.days!==null?e.days:e.low,F=k=>Ft(new Date(this.now+k*De)),x=k=>`--_x:${b(k).toFixed(4)}`,ve=b(0)>.18;return r`<div class="chart" role="img" aria-label=${a("frames.bat.chartLabel")}>
      ${[100,50,0].map(k=>r`<span class="yl" style="--_y:${(u(k)/qe).toFixed(4)}">${K(k)}</span>`)}
      <svg viewBox="0 0 ${we} ${qe}" preserveAspectRatio="none" aria-hidden="true">
        ${[0,50,100].map(k=>oe`<path class="grid" d="M0 ${u(k)}H${we}"></path>`)}
        ${z?oe`<path class="rise" d="M${p(S)} ${ye/2}V${150}"></path>`:c}
        <path class="now" d="M${p(0)} ${ye/2}V${150}"></path>
        ${v}${y}
        <path class="hist" d=${m}></path>
      </svg>
      ${z?r`<span class="mk" style=${x(S)}>${a("frames.bat.rise")}</span>`:c}
      ${ve?r`<span class="xl l" style="--_x:0">${F(l)}</span>`:c}
      <span class="xl today" style=${x(0)}>${a("frames.bat.today")}</span>
      ${b(R)-b(0)>.14?r`<span class="xl ${b(R)>.88?"r":""}" style=${x(Math.min(R,f))}>${F(R)}</span>`:c}
      ${e.window_days>0?r`<div class="basis" style="--_x:${b(-e.window_days).toFixed(4)};--_w:${(b(0)-b(-e.window_days)).toFixed(4)}">
            <span>${a("frames.bat.basisRule",{n:Math.max(1,Math.floor(e.window_days))})}</span>
          </div>`:c}
    </div>`}};h([w({attribute:false})],pe.prototype,"reply",void 0);h([w({type:Number})],pe.prototype,"now",void 0);pe=h([E("af-battery-chart")],pe);var wa=1440,me=class extends P{constructor(...e){super(...e),this.rows=[],this.name=""}static{this.styles=[M,C`:host{display: block;max-width: var(--af-measure);}:host([hidden]){display: none;}h3{margin: 0 0 var(--af-info-sub-gap);font: var(--af-type-sub);}ul{margin: 0;padding: 0;list-style: none;font: var(--af-type-ui);font-variant-numeric: tabular-nums;}li{display: flex;justify-content: space-between;gap: var(--af-space-4);padding: var(--af-space-2) 0;border-top: var(--af-border);}li.current{font: var(--af-type-ui-strong);}.set{margin-left: var(--af-space-2);font: var(--af-type-meta);color: var(--af-text-2);}.range{text-align: right;}p{margin: var(--af-info-sub-gap) 0 0;font: var(--af-type-meta);color: var(--af-text-2);text-wrap: pretty;}`]}willUpdate(){this.toggleAttribute("hidden",this.rows.length===0)}render(){if(this.rows.length===0)return c;const e=this.rows.find(s=>s.current),{rows:t}=It(this.rows,e?Math.round(wa/e.per_day):0);return r`<h3>${a("frames.bat.whatIf.title")}</h3>
      <ul>
        ${t.map(s=>r`<li class=${s.now?"current":""}>
            <span>${s.label}${s.now?r`<span class="set">${a("frames.bat.whatIf.set")}</span>`:c}</span>
            <span class="range">${s.range}</span>
          </li>`)}
      </ul>
      ${this.rows.some(s=>s.method==="bounds")?r`<p>${a("frames.bat.whatIf.bounds",{name:this.name})}</p>`:c}`}};h([w({attribute:false})],me.prototype,"rows",void 0);h([w()],me.prototype,"name",void 0);me=h([E("af-battery-what-if")],me);var ya=C`.one section.battery{margin-inline: var(--fr-inline);}.bat-figure{display: flex;flex-direction: column;gap: var(--af-info-sub-gap);max-width: var(--af-measure);}.bat-pct{display: inline-flex;align-items: center;gap: var(--af-space-2);font: var(--af-type-figure);font-variant-numeric: tabular-nums;}.bat-pct.warn{color: var(--af-warning-text);}.bat-pct.low{color: var(--af-danger-text);}.bat-head{margin: 0;font: var(--af-type-body);text-wrap: pretty;}.bat-small{margin: 0;font: var(--af-type-meta);color: var(--af-text-2);text-wrap: pretty;}.bat-small a{color: var(--af-accent-text);}.bat-more{display: flex;flex-direction: column;gap: var(--af-info-sub-gap);max-width: var(--af-measure);}.sq.soon{--swatch: var(--af-warning);outline: var(--af-line-w) solid var(--af-warning-edge);}.row-chev{color: var(--af-text-2);}p + .more-link, dl + .more-link{display: flex;width: fit-content;margin-top: var(--af-text-action-gap);}.data-links{display: flex;flex-direction: column;align-items: flex-start;gap: var(--af-text-action-gap);margin-top: var(--af-text-action-gap);}.data-links > *{display: inline-flex;align-items: center;min-height: var(--af-target-min);font: var(--af-type-ui);}.rows{display: block;}.orient-row{display: flex;flex-direction: column;align-items: flex-start;gap: var(--af-space-3);}.orient-row af-segmented{flex: 0 0 auto;min-width: var(--af-toolbar-field-w);}.orient-help{margin: 0;font: var(--af-type-meta);color: var(--af-text-2);text-wrap: pretty;}dl{display: grid;grid-template-columns: max-content minmax(0, 1fr);gap: var(--af-space-2) var(--af-space-6);margin: var(--af-info-head-gap) 0 0;font: var(--af-type-ui);font-weight: var(--af-weight-regular);}dt{color: var(--af-text-2);}dd{display: flex;align-items: center;gap: var(--af-space-2);margin: 0;min-width: 0;overflow-wrap: anywhere;font-variant-numeric: tabular-nums;}dd.id{font: var(--af-type-code);}.doomed{display: flex;align-items: center;gap: var(--af-space-3);margin-top: var(--af-space-4);padding: var(--af-space-3);background: var(--af-surface-sunken);border-radius: var(--af-radius-sm);}.doomed af-image{flex: none;width: var(--af-thumb-short);height: var(--af-thumb-long);border-radius: var(--af-radius-xs);}.doomed-text{min-width: 0;}.doomed-title{font: var(--af-type-picture);overflow-wrap: anywhere;}.doomed-saved{display: flex;align-items: center;gap: var(--af-space-1);margin-top: var(--af-space-1);color: var(--af-success-text);font: var(--af-type-meta);}@media (prefers-reduced-motion: reduce){.back af-icon{transition: none;}}`;At({"load.album.title":["Rahmen wird nach seinem Album gefragt","Asking the frame for its album"]});var H=class extends P{constructor(...e){super(...e),this.load={status:"loading"},this.gen1=false,this.orientation="portrait",this.admin=false,this.settingsHref="",this.store=new U(this)}static{this.styles=[M,_e,ue,C`:host{display: block;}.count{font: var(--af-type-meta);color: var(--af-text-2);font-variant-numeric: tabular-nums;}.count.almost, .count.full{color: var(--af-warning-text);}.strip{display: grid;grid-template-columns: repeat(5, minmax(0, 1fr));gap: var(--af-space-4) var(--af-space-3);}.strip > af-tooltip{display: block;min-width: 0;}.cell{position: relative;display: flex;flex-direction: column;gap: var(--af-space-2);min-width: 0;outline-offset: var(--af-focus-offset);}.thumb{position: relative;aspect-ratio: 3 / 4;background: var(--af-surface-sunken);border-radius: var(--af-radius-xs);overflow: hidden;box-shadow: var(--af-shadow-thumb);transition: transform var(--af-dur-fast) var(--af-ease-std);}@media (hover: hover){.cell:hover .thumb{transform: translateY(calc(-1 * var(--af-space-0)));}}.cell:active .thumb{transform: scale(var(--af-press-scale));}:host([orientation="landscape"]) .thumb{aspect-ratio: 4 / 3;}.thumb af-image{width: 100%;height: 100%;}.cell:focus-visible{outline: none;}.cell:focus-visible .thumb{box-shadow: var(--af-picture-focus-ring);}.cell.on .thumb::after{content: "";position: absolute;left: 0;right: 0;bottom: 0;height: var(--af-sweep-w);background: var(--af-picture-select);transform-origin: left center;animation: draw var(--af-dur-slow) var(--af-ease-out) both;}@keyframes draw{from{transform: scaleX(0);}}@media (prefers-reduced-motion: reduce){.cell.on .thumb::after{animation: none;}.cell:hover .thumb{transform: none;}}af-notice, af-inline-error, af-skeleton-gate{margin-top: var(--af-info-flow);}af-notice{padding-block: 0;}.sec-head + *{margin-top: 0;}`]}noApp(){try{return this.admin&&this.store.state.appConnection==="none"}catch{return false}}action(e,t,s){return this.admin?r`<af-button size="sm" href=${t} icon=${s??c} @click=${i=>ie(i,this,t)}>${e}</af-button>`:c}head(e,t){const s=t==="almost"?`, ${a("frames.album.almostFull")}`:t==="full"?`, ${a("frames.album.full")}`:"";return r`<div class="sec-head">
      <h2 class="section-heading">${a("frames.album.title")} <af-help topic="help.frame.album" about=${a("frames.album.title")}></af-help></h2>
      <span class="count ${t??""}">${e}${s}</span>
    </div>`}render(){const e=this.load;if(e.status==="error"&&(e.code==="app_not_connected"||e.code==="app_auth_failed"))return e.code==="app_auth_failed"?r`${this.head("",null)}<af-notice tone="warning" text=${a("frames.album.lost.title")} detail=${a("frames.album.lost.text")}
            >${this.action(a("frames.album.lost.action"),Qe,"external")}</af-notice
          >`:r`${this.head("",null)}<af-notice tone="neutral" text=${a("frames.album.connect.text")}
            >${this.action(a("frames.album.connect.action"),this.settingsHref)}</af-notice
          >`;if(e.status==="error")return r`${this.head("",null)}<af-inline-error
        headline=${a("frames.album.unavailable")}
        message=${a("frames.album.unavailable.text")}
        retry-label=${a("frames.album.unavailable.action")}
      ></af-inline-error>`;if(e.status==="loading")return r`${this.head("",null)}<af-skeleton-gate loading
        ><af-progress-line slot="skeleton" text=${a("load.album.title")}></af-progress-line
      ></af-skeleton-gate>`;const{entries:t,capacity:s}=e,i=Bt(t.length,s),o=a("frames.album.count",{n:T(t.length),max:T(s)});return r`${this.head(o,i==="ok"?null:i)}
      <div class="strip" role="list">
        ${t.map((l,d)=>{const f=l.title??a("frames.album.slot",{n:d+1}),p=l.on_frame?`${f}, ${a("frames.album.showing")}`:f;return r`<af-tooltip text=${p}>
            <div class="cell ${l.on_frame?"on":""}" role="listitem" tabindex="0" aria-label=${p}>
              <div class="thumb"><af-image src=${l.proxied_thumb_url} alt="" eager></af-image></div>
            </div>
          </af-tooltip>`})}
      </div>
      ${i==="full"&&this.noApp()?r`<af-notice tone="warning" text=${a("frames.album.full.title")} detail=${a("frames.album.full.text")}
            >${this.action(a("frames.album.full.action"),this.settingsHref)}</af-notice
          >`:c}
      ${this.gen1?r`<af-notice tone="neutral" text=${a("frames.album.gen1")} help="help.frame.gen1Rotation"></af-notice>`:c}`}};h([w({attribute:false})],H.prototype,"load",void 0);h([w({type:Boolean})],H.prototype,"gen1",void 0);h([w({reflect:true})],H.prototype,"orientation",void 0);h([w({type:Boolean})],H.prototype,"admin",void 0);h([w({attribute:"settings-href"})],H.prototype,"settingsHref",void 0);H=h([E("af-frame-album")],H);var ae=class extends P{constructor(...e){super(...e),this.deviceId="",this.basePath="",this.frameAlbumCount=null,this.store=new U(this),this.tick=new Ge(this)}static{this.styles=[M,_e,C`:host{display: block;}af-list-item{margin: 0 calc(-1 * var(--af-row-inset));}.sentence{display: block;max-width: var(--af-measure);font: var(--af-type-body);color: var(--af-text);white-space: normal;text-wrap: pretty;transition: opacity var(--af-dur-fast) var(--af-ease-std);}.lines{display: grid;}.lines span{display: block;font: var(--af-type-meta);color: var(--af-text-2);}.lines span + span{margin-top: var(--af-space-0);}af-icon.lead{color: var(--af-text-2);}af-notice + af-notice{margin-top: var(--af-space-2);}.skeleton{display: grid;gap: var(--af-space-2);max-width: var(--af-measure);}@media (prefers-reduced-motion: reduce){.sentence{transition: none;}}`]}edit(){$(this,"af-edit")}go(e){$(this,"af-navigate",e)}async resume(){const e=this.store.value;try{const t=be(ce(this.deviceId,e.state));t&&await e.actions.setRotationEnabled(t.id,true)}catch(t){e.toast(a("frames.commandFailed",{reason:q(t)}),{tone:"red"})}}action(e){switch(e.action){case"resume":return r`<af-button size="sm" variant="secondary" @click=${()=>{this.resume()}}>${a("shows.resume")}</af-button>`;case"change":return r`<af-button size="sm" variant="secondary" @click=${()=>this.edit()}>${a("shows.edit")}</af-button>`;case"add":return r`<af-button size="sm" variant="secondary" @click=${()=>this.go(`${this.basePath}/library`)}>${a("shows.state.addPictures")}</af-button>`;case"sleep":return r`<af-button size="sm" variant="secondary" @click=${()=>this.go(`${this.basePath}/schedules`)}>${a("shows.state.neverAction")}</af-button>`;default:return c}}render(){const e=this.store.value,{state:t}=e,s=e.frame(this.deviceId),i=t.status==="ready"&&(()=>{const x=ce(this.deviceId,t);return x.kind!=="several"&&be(x)?.mode!=="rotate"})(),o=r`<div class="sec-head">
      <h2 class="section-heading">${a("shows.title")} <af-help topic="help.schedules" about=${a("shows.title")}></af-help></h2>
      ${t.isAdmin&&t.status==="ready"?r`<af-button class="more-link" variant="link" @click=${()=>this.edit()}>${a(i?"shows.setup":"shows.edit")}</af-button>`:c}
    </div>`;if(!s||t.status!=="ready")return r`<section class="sec">
        ${o}
        <div class="skeleton" aria-hidden="true"><af-skeleton line></af-skeleton><af-skeleton line style="--af-skeleton-w: 60%"></af-skeleton></div>
      </section>`;const l=new Date(this.tick.now),d=ce(this.deviceId,t),f=be(d),p=aa(d,t.albums,s),u=!!f&&f.enabled&&f.mode==="rotate",m=t.sleep.frames.find(x=>x.device_id===this.deviceId),v=u&&d.kind!=="several"?oa(m,s.next_change?.at??null,l):"",y=d.kind==="several"?St(d.rotations.map(x=>x.name||t.albums.find(ve=>ve.id===x.album_id)?.name||a("sched.row.noAlbum"))):ra(d),b=fa({shows:d,albums:t.albums,entry:s,frameName:e.frameName(this.deviceId),sleep:m,budgetExhausted:e.budgetExhausted(),isAdmin:t.isAdmin,now:l,libraryTotal:e.library({})?.total??null,frameAlbumCount:this.frameAlbumCount}),S=na(d.kind==="several"?null:f),z=d.kind==="several"&&t.isAdmin?`${this.basePath}/schedules`:"",R=r`<af-icon class="lead" slot="leading" name=${S} size="20" aria-hidden="true"></af-icon>
      <span class="sentence">${p}</span>
      <span slot="meta" class="lines">${v?r`<span>${v}</span>`:c}${y?r`<span>${y}</span>`:c}</span>
      ${t.isAdmin?r`<af-icon slot="trailing" name="next" size="18" aria-hidden="true"></af-icon>`:c}`,F=t.isAdmin?r`<af-list-item href=${z} @click=${x=>this.rowClick(x,z)}>${R}</af-list-item>`:r`<af-list-item static>${R}</af-list-item>`;return r`<section class="sec">
      ${o}${F} ${b.map(x=>r`<af-notice tone=${x.tone} text=${x.text}>${this.action(x)}${x.help?r`<af-help topic=${x.help}></af-help>`:c}</af-notice>`)}
    </section>`}rowClick(e,t){if(!t){this.edit();return}e.button!==0||e.metaKey||e.ctrlKey||e.shiftKey||e.altKey||(e.preventDefault(),this.go(t))}};h([w({attribute:"device-id"})],ae.prototype,"deviceId",void 0);h([w({attribute:"base-path"})],ae.prototype,"basePath",void 0);h([w({attribute:false})],ae.prototype,"frameAlbumCount",void 0);ae=h([E("af-frame-shows")],ae);var $a=C`.form{display: flex;flex-direction: column;gap: var(--af-space-6);padding: var(--af-space-1) 0 var(--af-space-4);}fieldset{margin: 0;padding: 0;border: 0;min-width: 0;}legend{padding: 0;margin-bottom: var(--af-space-2);font: var(--af-type-ui-strong);}.live{margin: 0;max-width: var(--af-measure);font: var(--af-type-body);color: var(--af-text);text-wrap: pretty;}.helper{margin-top: var(--af-space-2);font: var(--af-type-meta);color: var(--af-text-2);}.helper.warn{color: var(--af-warning-text);}.helper.err{color: var(--af-danger-text);}.group{border: var(--af-border);border-radius: var(--af-radius-md);overflow: hidden;}.group > af-list-item{border-bottom: var(--af-border);}.group > af-list-item:last-child{border-bottom: 0;}.albums{margin-top: var(--af-space-4);}.albums-empty{margin-top: var(--af-space-4);border: var(--af-border);border-radius: var(--af-radius-md);}.cover{flex: none;width: var(--af-thumb-xs);aspect-ratio: 3 / 4;border-radius: var(--af-radius-xs);background: var(--af-pressed);outline: var(--af-line-w) solid var(--af-line-on-text);outline-offset: calc(-1 * var(--af-line-w));}.picture{flex: none;width: var(--af-thumb-xs);aspect-ratio: 3 / 4;border-radius: var(--af-radius-xs);overflow: hidden;}.order{min-width: var(--af-space-4);text-align: end;font: var(--af-type-meta);font-variant-numeric: tabular-nums;color: var(--af-text-2);}.range{font: var(--af-type-meta);font-variant-numeric: tabular-nums;color: var(--af-text-2);}.empty{color: var(--af-warning-text);}.stale{opacity: var(--af-dim-stale);}.meta-sk{display: block;--af-skeleton-w: 70%;}.row2{display: flex;flex-wrap: wrap;gap: var(--af-space-3);align-items: center;padding: var(--af-space-2) var(--af-row-inset) var(--af-space-3);}.row2 af-segmented{flex: 0 1 var(--af-tile-min);}.interval{flex: none;}.span{display: flex;flex-direction: column;gap: var(--af-space-3);}.times{display: grid;grid-template-columns: 1fr 1fr;gap: var(--af-space-3);}.send{margin-top: var(--af-space-3);}.link-row{display: flex;flex-wrap: wrap;align-items: baseline;gap: var(--af-space-3);}.link-row p{margin: 0;font: var(--af-type-body);color: var(--af-text);}.back .helper{max-width: var(--af-measure);}.footer{width: 100%;display: flex;flex-direction: column;gap: var(--af-space-2);padding-bottom: var(--af-space-3);}.cost{margin: 0;max-width: var(--af-measure);font: var(--af-type-meta);color: var(--af-text-2);transition: opacity var(--af-dur-base) var(--af-ease-std);}.actions{display: flex;flex-wrap: wrap;align-items: center;gap: var(--af-space-3);}.costs{display: flex;flex-direction: column;gap: var(--af-space-2);}.actions .spacer{flex: 1;}.err{margin: 0;font: var(--af-type-meta);color: var(--af-danger-text);}`;var xa=4e3,ka=2e3,O=class extends P{constructor(...n){super(...n),this.open=false,this.deviceId="",this.basePath="",this.frameAlbumCount=null,this.store=new U(this),this.draft=ze(),this.baseline="",this.origin={shows:{kind:"none"},ownId:void 0,replaceIds:[],before:[],windowsLocked:false},this.preview=null,this.previewing=false,this.saving=false,this.error="",this.custom=false,this.unit="min",this.discardOpen=false,this.pickerOpen=false,this.switched=false,this.creatingAlbum=false,this.debounce=0,this.previewSeq=0,this.switchedTimer=0,this.requested=new Set}willUpdate(n){n.has("open")&&this.open&&this.begin()}disconnectedCallback(){super.disconnectedCallback(),window.clearTimeout(this.debounce),window.clearTimeout(this.switchedTimer)}begin(){const{state:n}=this.store.value,e=ce(this.deviceId,n);let t,s,i=[],o=[];if(e.kind==="own")t=structuredClone({...e.rotation,id:void 0}),s=e.rotation.id,o=[e.rotation];else if(e.kind==="several"){const f=e.rotations.filter(u=>u.target_type==="frame"),p=f[0]??e.rotations[0];t=structuredClone({...p,id:void 0}),s=f[0]?.id,i=f.slice(1).map(u=>u.id),o=f}else if(e.kind==="wall")t=structuredClone({...e.rotations[0],id:void 0});else{const f=n.albums.find(p=>p.image_ids.length>0)??n.albums[0];t={...ze(),album_id:f?.id??"",album_ids:f?[f.id]:[],mode:"static"}}t={...t,...ta(t),target_type:"frame",target_id:this.deviceId,replaces_place:true,enabled:true};const l=la(t),d=t.windows.length>1||t.source==="albums"&&t.windows.some(f=>!!f.album_id&&!l.includes(f.album_id));this.origin={shows:e,ownId:s,replaceIds:i,before:o,windowsLocked:d},this.draft=t,this.baseline=this.signature(t),this.custom=!Ze.includes(t.interval_minutes),this.unit=t.interval_minutes%60===0?"h":"min",this.error="",this.preview=null,this.saving=false,this.discardOpen=false,this.pickerOpen=false,this.switched=false,this.queuePreview(true),this.ensureLibrary()}signature(n){const{id:e,...t}=n;return JSON.stringify(t)}dirty(){return this.signature(this.draft)!==this.baseline}async ensureLibrary(){const n=this.store.value;try{let e=n.library({})??await n.loadLibrary({},false,200);for(;!e.done&&!e.error&&!e.loading&&e.images.length<ka;)e=await n.loadLibrary({},true,200);for(const t of n.state.albums)this.requested.has(t.id)||this.coverOf(t)||t.image_ids.length===0||(this.requested.add(t.id),n.loadLibrary({album:t.id},false,1).catch(()=>{}))}catch{}this.requestUpdate()}coverOf(n){const e=this.store.value;return(n.cover_image_id?e.image(n.cover_image_id):void 0)??e.library({album:n.id})?.images[0]}patch(n){this.draft={...this.draft,...n},this.error="",this.queuePreview()}modeId(){return this.draft.mode==="static"?"static":this.draft.order==="shuffle"?"shuffle":"sequential"}setMode(n){n==="static"?this.patch({mode:"static"}):this.patch({mode:"rotate",order:n})}setSource(n){if(n==="frame"){const e=this.draft.mode==="rotate"&&this.draft.order==="shuffle";this.patch({source:n,order:"sequential"}),e&&this.flagSwitched();return}this.patch({source:n})}flagSwitched(){this.switched=true,window.clearTimeout(this.switchedTimer),this.switchedTimer=window.setTimeout(()=>this.switched=false,xa)}toggleAlbum(n){const e=this.draft.album_ids.includes(n)?this.draft.album_ids.filter(t=>t!==n):[...this.draft.album_ids,n];this.patch({album_ids:e,album_id:e[0]??""})}removeAlbum(n){const e=this.draft.album_ids.filter(t=>t!==n);this.patch({album_ids:e,album_id:e[0]??""})}setTime(n){this.origin.windowsLocked||(n?this.draft.windows.length===0&&this.patch({windows:[{days:[...tt],...ca,album_id:this.draft.album_ids[0]??""}]}):this.patch({windows:[]}))}setWindow(n){this.patch({windows:this.draft.windows.map((e,t)=>t===0?{...e,...n}:e)})}setUnit(n){this.unit=n;const e=this.draft.interval_minutes;n==="h"&&e%60!==0&&this.patch({interval_minutes:Math.max(1,Math.round(e/60))*60})}albums(){return this.store.value.state.albums}payload(){const n=this.albums(),e=new Set(n.map(l=>l.id)),t=this.draft.album_ids.filter(l=>e.has(l)),s=this.draft.windows,i=this.origin.windowsLocked?s:s.map(l=>({...l,album_id:t[0]??""})),o=this.origin.before.find(l=>l.id===this.origin.ownId);return{...this.origin.ownId?{id:this.origin.ownId}:{},target_type:"frame",target_id:this.deviceId,replaces_place:true,mode:this.draft.mode,source:this.draft.source,album_ids:t,album_id:t[0]??"",order:this.draft.source==="frame"?"sequential":this.draft.order,interval_minutes:this.draft.interval_minutes,windows:i,enabled:true,...o?.name?{name:o.name}:{}}}queuePreview(n=false){window.clearTimeout(this.debounce),this.previewing=true;const e=async()=>{const t=++this.previewSeq;try{const s=await this.store.value.actions.previewRotationUsage(this.payload());t===this.previewSeq&&(this.preview=s)}catch{t===this.previewSeq&&(this.preview=null)}finally{t===this.previewSeq&&(this.previewing=false)}};this.debounce=window.setTimeout(()=>{e()},n?0:300)}costOf(){return this.preview?.per_interval.find(n=>n.minutes===this.draft.interval_minutes)??null}blocked(){const n=this.draft;return n.mode==="static"?"":n.source==="albums"&&this.draft.album_ids.filter(e=>this.albums().some(t=>t.id===e)).length===0?a("shows.source.albumsNone"):n.interval_minutes>=et(1)?n.windows.some(e=>e.days.length===0)?a("sched.ed.noDays"):n.windows.some(e=>Number.isNaN(Pe(e.start))||Number.isNaN(Pe(e.end))||e.start===e.end)||ha(n.windows).size>0?a("sched.ed.block.window"):this.costOf()?.fits===false?a("sched.ed.block.budget"):"":a("sched.ed.block.interval")}close(){$(this,"af-close")}cancel(){this.saving||(this.dirty()?this.discardOpen=true:this.close())}async save(){if(this.blocked()||this.saving)return;const n=this.store.value;if(this.draft.mode==="static"&&this.origin.shows.kind==="none")return this.close();this.saving=true,this.error="";try{await n.actions.saveFrameShows(this.deviceId,this.payload(),this.origin.replaceIds);const e=this.origin.replaceIds.length>0?{label:a("shows.ed.undo"),run:()=>{this.restore(this.origin.before)}}:void 0;n.toast(a("term.saved"),{tone:"green",...e?{action:e}:{}}),this.close()}catch(e){this.error=e instanceof Error&&e.message?a("sched.ed.saveFailedWhy",{reason:e.message}):a("sched.ed.saveFailed"),this.saving=false}}async restore(n){const e=this.store.value;try{await e.actions.restoreRotations(n)}catch{e.toast(a("sched.toast.saveFailed"),{tone:"red"})}}async backToWall(){const n=this.store.value,e=this.origin.before,t=this.origin.shows.kind==="own"?this.origin.shows.replacesWalls:[];if(!(e.length===0||this.saving)){this.saving=true;try{for(const s of e)await n.actions.deleteRotation(s.id);n.toast(a("shows.ed.backToWallDone",{frame:n.frameName(this.deviceId),wall:t.map(s=>s.name).join(", ")}),{tone:"green",action:{label:a("shows.ed.undo"),run:()=>{this.restore(e)}}}),this.close()}catch(s){this.error=s instanceof Error&&s.message?a("sched.ed.saveFailedWhy",{reason:q(s)}):a("sched.ed.saveFailed"),this.saving=false}}}};h([w({type:Boolean})],O.prototype,"open",void 0);h([w({attribute:"device-id"})],O.prototype,"deviceId",void 0);h([w({attribute:"base-path"})],O.prototype,"basePath",void 0);h([w({attribute:false})],O.prototype,"frameAlbumCount",void 0);h([g()],O.prototype,"draft",void 0);h([g()],O.prototype,"preview",void 0);h([g()],O.prototype,"previewing",void 0);h([g()],O.prototype,"saving",void 0);h([g()],O.prototype,"error",void 0);h([g()],O.prototype,"custom",void 0);h([g()],O.prototype,"unit",void 0);h([g()],O.prototype,"discardOpen",void 0);h([g()],O.prototype,"pickerOpen",void 0);h([g()],O.prototype,"switched",void 0);h([g()],O.prototype,"creatingAlbum",void 0);function ze(){return{target_type:"frame",target_id:"",album_id:"",album_ids:[],source:"albums",mode:"rotate",replaces_place:true,interval_minutes:180,windows:[],order:"shuffle",enabled:true}}var _a=class extends O{renderLive(){const n=this.store.value,e=n.frame(this.deviceId),t=sa(this.draft,this.albums(),!!e?.reported_may_lag),s=n.frameName(this.deviceId),i=this.origin.shows,o=i.kind==="wall"&&this.origin.before.length===0?r`<af-notice tone="neutral" text=${a("shows.ed.inherit",{frame:s,wall:i.places.map(l=>l.name).join(", ")})}></af-notice>`:i.kind==="several"?r`<af-notice tone="neutral" text=${a("shows.ed.replaceSeveral",{n:i.rotations.length,frame:s})}></af-notice>`:c;return r`<p class="live" aria-live="polite">${t}</p>
      ${o}`}renderMode(){const n=this.draft.source==="frame",e=this.store.value.frame(this.deviceId),t=!!e&&Dt(e);return r`<fieldset>
      <legend>${a("shows.ed.mode")} <af-help topic="help.schedules" about=${a("shows.ed.mode")}></af-help></legend>
      <af-segmented
        class="mode"
        label=${a("shows.ed.mode")}
        .options=${[{id:"static",label:a("shows.mode.static"),icon:"still"},{id:"shuffle",label:a("shows.mode.shuffle"),icon:"shuffle",disabled:n,disabledReason:n?a("shows.mode.shuffleFrameOff"):""},{id:"sequential",label:a("shows.mode.sequential"),icon:"ordered"}]}
        .value=${this.modeId()}
        @af-change=${s=>this.setMode(s.detail)}
      ></af-segmented>
      <div class="helper" aria-live="polite">${a(`shows.mode.${this.modeId()}Meta`)}</div>
      ${this.switched?r`<div class="helper" role="status">${a("shows.modeSwitched")}</div>`:c}
      ${t?r`<af-notice tone="warning" text=${a("shows.state.ownSlideshow")}></af-notice>`:c}
    </fieldset>`}renderPicture(){const n=this.store.value,e=n.frame(this.deviceId);if(!e)return r``;const t=je({entry:e,delivery:n.activeDelivery(this.deviceId),externalAt:n.state.externalChange[this.deviceId],nowMs:Date.now()});return r`<fieldset>
      <legend>${a("shows.ed.picture")}</legend>
      <div class="group">
        <af-list-item static>
          ${e.current_url?r`<af-image class="picture" slot="leading" src=${e.current_url} avg-color=${e.avg_color??""} alt="" eager></af-image>`:r`<span class="picture" slot="leading"></span>`}
          ${e.current_title??a("shows.ed.pictureUnknown")}
          <span slot="meta">${t.text}</span>
        </af-list-item>
      </div>
      <af-button class="send" variant="secondary" icon="send" @click=${()=>this.pickerOpen=true}>${a("shows.ed.sendOther")}</af-button>
      <div class="helper">${a("shows.ed.sendOtherHelp")}</div>
    </fieldset>`}renderCover(n){const e=this.coverOf(n);return e?r`<af-image class="cover" slot="leading" thumb=${e.thumb_url} avg-color=${e.avg_color} edge-light eager></af-image>`:r`<span class="cover" slot="leading"></span>`}async albumFromAll(){const n=this.store.value;if(!this.creatingAlbum){this.creatingAlbum=true;try{n.invalidateLibrary({});let e=await n.loadLibrary({},false,200);for(;!e.done&&!e.error&&!e.loading;)e=await n.loadLibrary({},true,200);if(!e.done)throw new Error(e.error??"library incomplete");const t=await n.actions.createAlbum(a("sched.ed.albumAllName"),e.images.map(s=>s.id));this.patch({album_ids:[t.id],album_id:t.id})}catch{this.error=a("sched.ed.albumFromAllFailed")}finally{this.creatingAlbum=false}}}renderAlbums(){const n=this.store.value,e=this.albums(),t=this.draft.album_ids,s=da(this.draft,e);if(e.length===0&&s.length===0){const o=n.library({})?.total??0;return r`<div class="albums-empty">
        <af-empty tier="section" headline=${a("shows.album.none")}>
          ${o>0?r`<af-button icon="plus" ?loading=${this.creatingAlbum} @click=${()=>{this.albumFromAll()}}>${a("shows.album.fromAll")}</af-button>`:r`<af-button icon="upload" @click=${()=>$(this,"af-navigate",`${this.basePath}/library`)}>${a("shows.album.upload")}</af-button>`}
        </af-empty>
      </div>`}const i=t.length>=2&&this.draft.order==="sequential"&&this.draft.mode==="rotate";return r`<fieldset class="albums">
      <legend>${a("shows.source.pick")}</legend>
      <div class="group">
        ${e.map(o=>{const l=t.includes(o.id),d=o.image_ids.length;return r`<af-list-item checkable .checked=${l} @af-toggle=${()=>this.toggleAlbum(o.id)}>
            ${this.renderCover(o)}${o.name}
            <span slot="meta" class=${d===0?"empty":""}>${d===0?a("shows.album.empty"):a("shows.album.count",{n:d})}</span>
            ${l&&i?r`<span slot="trailing" class="order">${t.indexOf(o.id)+1}</span>`:c}
          </af-list-item>`})}
        ${s.map(o=>r`<af-list-item checkable checked @af-toggle=${()=>this.removeAlbum(o)}> <span class="cover" slot="leading"></span>${a("shows.album.deleted")} </af-list-item>`)}
      </div>
      ${s.length>0?r`<div class="helper">${a("shows.album.dropped")}</div>`:c}
    </fieldset>`}renderPool(){const n=this.store.value,e=this.draft;if(e.source!=="albums")return c;const t=Jt(n.frame(this.deviceId).info),s=Zt(e,this.albums(),n.library({})?.images??[],n.library({})?.total??null,this.frameAlbumCount,t.orientation);if(!s.total)return c;const i=n.frameName(this.deviceId),o=s.fit!==null?a("shows.poolFit",{n:T(s.total),fit:T(s.fit),orientation:a(`shows.orientation.${t.orientation}`),frame:i}):a("shows.pool",{n:T(s.total)}),l=e.album_ids.flatMap(f=>this.albums().find(p=>p.id===f)?.name??[]).map(f=>a("shows.quote",{name:f})),d=e.mode==="rotate"&&e.order==="sequential"&&l.length>=2?` ${a("shows.poolOrder",{first:l[0],rest:new Intl.ListFormat(fe(),{style:"long",type:"conjunction"}).format(l.slice(1))})}`:"";return r`<div class="helper">${o}${d}</div>`}renderSource(){const n=this.store.value,e=n.frame(this.deviceId),t=this.draft,s=this.albums(),i=t.album_ids.filter(u=>s.some(m=>m.id===u)),o=new Set(i.flatMap(u=>s.find(m=>m.id===u)?.image_ids??[])).size,l=n.library({})?.total??null,d=e?.info.capabilities.next_previous==="supported",f=e?.info.capabilities.upload_joins_rotation==="unsupported",p=(u,m,v,y)=>r`<af-list-item radio ?selected=${t.source===u} @af-activate=${()=>this.setSource(u)}>
        <af-icon slot="leading" name=${m} size="20" aria-hidden="true"></af-icon>${v}<span slot="meta">${y}</span>
        ${t.source===u?r`<af-icon slot="trailing" name="check" aria-hidden="true"></af-icon>`:c}
      </af-list-item>`;return r`<fieldset>
      <legend>${a("shows.ed.source")} <af-help topic="help.schedules.order" about=${a("shows.ed.source")}></af-help></legend>
      <div class="group" role="radiogroup" aria-label=${a("shows.ed.source")}>
        ${p("albums","album",a("shows.source.albums"),i.length===0?a(t.source==="albums"?"shows.source.albumsNone":"shows.source.albumsIdle"):a("shows.source.albumsMeta",{n:i.length,pictures:T(o)}))}
        ${p("library","library",a("shows.source.library"),l===null?"\u2026":a("shows.source.libraryMeta",{n:l}))}
        ${d?p("frame","frames",a("shows.source.frame"),this.frameAlbumCount===null?a("shows.source.frameMetaUnknown"):a("shows.source.frameMeta",{n:this.frameAlbumCount,max:10})):c}
      </div>
      ${t.source==="albums"?this.renderAlbums():c} ${this.renderPool()} ${t.source==="frame"&&f?r`<div class="helper">${a("shows.state.gen1")}</div>`:c}
    </fieldset>`}},Le=class extends _a{static{this.styles=[M,$a]}renderPresets(){const e=this.store.value.frame(this.deviceId)?.status?.battery??null,t=this.draft,s=et(1),i=Ze.map(v=>Ee(v,this.preview,this.deviceId,typeof e=="number"?e:null,s)),o=this.preview!==null,l=this.previewing&&!o,d=(v,y,b,S,z,R,F,x)=>r`<af-list-item radio density="compact" data-key=${v} ?disabled=${S} ?selected=${y} @af-activate=${b}>
        ${z}
        <span slot="meta" class=${this.previewing&&o?"stale":""}>${R??(l?r`<af-skeleton class="meta-sk" line></af-skeleton>`:c)}</span>
        ${F?r`<span slot="trailing" class="range">${F}</span>`:c} ${x?r`<div slot="detail">${x}</div>`:c}
      </af-list-item>`,f=t.interval_minutes<s,p=this.unit==="h"?t.interval_minutes/60:t.interval_minutes,u=this.custom?Ee(t.interval_minutes,this.preview,this.deviceId,typeof e=="number"?e:null,s):null,m=r`<div class="row2">
        <af-field
          class="interval"
          variant="value"
          chars="4"
          type="decimal"
          stepper
          .min=${this.unit==="h"?1:5}
          .step=${this.unit==="h"?1:5}
          aria-name=${a("sched.ed.interval")}
          ?error=${f}
          .value=${Number.isFinite(p)?String(p):""}
          @af-input=${v=>{const y=Number(v.detail),b=v.detail!==""&&Number.isFinite(y),S=b?Math.round(y*(this.unit==="h"?60:1)):0;b&&this.unit==="h"&&!Number.isInteger(y)&&(this.unit="min"),this.patch({interval_minutes:S})}}
        ></af-field>
        <af-segmented
          label=${a("sched.ed.unit")}
          .options=${[{id:"min",label:a("sched.unit.min")},{id:"h",label:a("sched.unit.h")}]}
          .value=${this.unit}
          @af-change=${v=>this.setUnit(v.detail==="min"?"min":"h")}
        ></af-segmented>
      </div>
      ${f?r`<div class="helper err">${a("sched.ed.intervalMin",{min:s,n:1})}</div>`:c}`;return r`<fieldset>
      <legend>${a("sched.ed.interval")} <af-help topic="help.schedules.minInterval" about=${a("sched.ed.interval")}></af-help></legend>
      <div class="group" role="radiogroup" aria-label=${a("sched.ed.interval")}>
        ${i.map(v=>d(String(v.minutes),!this.custom&&t.interval_minutes===v.minutes,()=>{this.custom=false,this.unit=v.minutes%60===0?"h":"min",this.patch({interval_minutes:v.minutes})},v.disabled,v.label,v.meta,v.range))}
        ${d("custom",this.custom,()=>this.custom=true,false,a("shows.preset.custom"),this.custom?u?.meta??null:"",this.custom?u?.range??null:null,this.custom?m:void 0)}
      </div>
    </fieldset>`}renderTime(){const e=this.store.value,t=this.draft,s=e.state.sleep.frames.find(m=>m.device_id===this.deviceId),i=e.state.sleep.plans.filter(m=>m.enabled&&s?.plan_ids.includes(m.id)),o={frame:m=>e.frameName(m),place:m=>e.state.places.find(v=>v.id===m)?.name??"",rotation:m=>e.state.rotations.find(v=>v.id===m)?.name??""},l=new Intl.DateTimeFormat(fe(),{weekday:"short"}),d=new Intl.DateTimeFormat(fe(),{weekday:"long"}),f=m=>l.format(new Date(2024,0,1+m)).replace(".","").slice(0,2),p=t.windows[0],u=this.origin.windowsLocked?r`<div class="link-row">
          <p>${a("shows.time.many",{n:t.windows.length})}</p>
          <af-button variant="link" @click=${()=>$(this,"af-navigate",`${this.basePath}/schedules/${this.origin.ownId??""}`)}>${a("shows.time.edit")}</af-button>
        </div>`:r`<af-segmented
            label=${a("shows.ed.time")}
            .options=${[{id:"all",label:a("shows.time.allDay")},{id:"between",label:a("shows.time.between")}]}
            .value=${p?"between":"all"}
            @af-change=${m=>this.setTime(m.detail==="between")}
          ></af-segmented>
          ${p?c:r`<div class="helper">${a("shows.time.allDayHelp")}</div>`}
          ${p?r`<div class="span">
                  <af-segmented
                    multiple
                    label=${a("shows.ed.time")}
                    .options=${tt.map(m=>({id:String(m),label:f(m),ariaLabel:d.format(new Date(2024,0,1+m))}))}
                    .values=${p.days.map(String)}
                    @af-change=${m=>this.setWindow({days:m.detail.map(Number).sort()})}
                  ></af-segmented>
                  <div class="times">
                    <af-field label=${a("sched.ed.from")} type="time" .value=${p.start} @af-input=${m=>this.setWindow({start:m.detail})}></af-field>
                    <af-field label=${a("sched.ed.to")} type="time" .value=${p.end} @af-input=${m=>this.setWindow({end:m.detail})}></af-field>
                  </div>
                  ${p.days.length===0?r`<div class="helper err">${a("sched.ed.noDays")}</div>`:c}
                </div>`:c}`;return r`<fieldset>
      <legend>${a("shows.ed.time")} <af-help topic="help.schedules.windows" about=${a("shows.ed.time")}></af-help></legend>
      ${u} ${i.map(m=>r`<div class="helper">${a("shows.time.sleep",{plan:a("shows.quote",{name:yt(m,o,e.state.places)})})}</div>`)}
      ${this.origin.ownId&&s?.dead_rotation_ids.includes(this.origin.ownId)?r`<div class="helper warn">${a("shows.time.never")}</div>`:c}
    </fieldset>`}renderCost(){const e=this.store.value,t=this.draft,s=e.state.usage,i=this.costOf(),o=this.preview,l=ea({mode:t.mode,source:t.source,deviceId:this.deviceId,cost:t.mode==="static"?null:i,callsPerChange:o?.calls_per_change??0,share:s.share,batteryRange:ia(o?.battery[this.deviceId],t.interval_minutes)}),d=e.budgetExhausted(),f=t.mode==="static"?0:i?.requests_per_day??0,p=i?.projected??s.used_today,u=o?.limit??s.share,m=d?"over":pa(p,u);return r`<div class="costs">
      ${l?r`<p class="cost ${this.previewing?"stale":""}" aria-live="polite">${l}</p>`:c}
      <af-budget-meter
        compact
        .used=${s.used_today}
        .others=${Math.max(0,p-s.used_today-f)}
        .mine=${f}
        .share=${s.share}
        .projected=${null}
        level=${m}
        ?stale=${this.previewing}
      ></af-budget-meter>
    </div>`}renderBack(){const e=this.store.value,t=this.origin.shows.kind==="own"?this.origin.shows.replacesWalls:[];if(t.length===0||this.origin.before.length===0)return c;const s=t.map(i=>i.name).join(", ");return r`<fieldset class="back">
      <af-button variant="destructive-quiet" icon="trash" ?disabled=${this.saving} @click=${()=>{this.backToWall()}}>${a("shows.ed.backToWall",{wall:s})}</af-button>
      <div class="helper">${a("shows.ed.backToWallHelp",{frame:e.frameName(this.deviceId),wall:s})}</div>
    </fieldset>`}renderFooter(e){return r`<div slot="footer" class="footer">
      ${this.error?r`<p class="err" role="alert">${this.error}</p>`:c}
      <div class="actions">
        <span class="spacer"></span>
        <af-button @click=${()=>this.cancel()}>${a("action.cancel")}</af-button>
        <af-button variant="primary" ?loading=${this.saving} loading-label=${a("action.saving")} disabled-reason=${e} ?disabled=${e!==""} @click=${()=>{this.save()}}
          >${a("action.save")}</af-button
        >
      </div>
    </div>`}render(){const e=this.store.value;if(!e.frame(this.deviceId))return r``;const t=this.draft,s=this.blocked(),i=t.mode==="rotate";return r`<af-sheet ?open=${this.open} focus-title heading=${a("shows.ed.title",{frame:e.frameName(this.deviceId)})} @af-close=${()=>this.cancel()}>
        <div class="form">
          ${this.renderLive()} ${this.renderMode()} ${i?r`${this.renderSource()} ${this.renderPresets()} ${this.renderTime()}`:this.renderPicture()} ${this.renderCost()}
          ${this.renderBack()}
        </div>
        ${this.renderFooter(s)}
      </af-sheet>
      <af-confirm
        ?open=${this.discardOpen}
        heading=${a("shows.ed.discard")}
        confirm-label=${a("shows.ed.discardConfirm")}
        @af-cancel=${()=>this.discardOpen=false}
        @af-confirm=${()=>{this.discardOpen=false,this.close()}}
      ></af-confirm>
      <af-frame-picker device-id=${this.deviceId} ?open=${this.pickerOpen} @af-close=${()=>this.pickerOpen=false}></af-frame-picker>`}};Le=h([E("af-shows-editor")],Le);var Ne=450,Aa=2e3,Be=["blur","black","white"],Sa=["portrait","landscape"];function at(){return Sa.map(n=>({id:n,label:a(`frames.orientation.${n}`),icon:n}))}function st(n){return(n+180)%360}var B=class extends P{constructor(...e){super(...e),this.deviceId="",this.open=false,this.name="",this.mat=0,this.status="idle",this.message="",this.store=new U(this),this.timer=0,this.statusTimer=0,this.pending={}}static{this.styles=[M,C`.form{display: flex;flex-direction: column;gap: var(--af-space-6);}.group{display: flex;flex-direction: column;gap: var(--af-space-2);}.label{font: var(--af-type-ui-strong);}.helper{font: var(--af-type-meta);color: var(--af-text-2);}.rooms{display: flex;flex-direction: column;}.floor{padding: var(--af-space-2) var(--af-space-4) 0;font: var(--af-type-meta);color: var(--af-text-3);}.status{display: inline-flex;align-items: center;gap: var(--af-space-2);min-height: var(--af-icon-lg);font: var(--af-type-meta);color: var(--af-text-2);opacity: 0;transform: translateY(var(--af-space-0));transition: opacity var(--af-dur-fast) var(--af-ease-out), transform var(--af-dur-fast) var(--af-ease-out);}.status.on{opacity: 1;transform: none;}.status.error{color: var(--af-danger-text);}.status .swatch{width: var(--af-mark);height: var(--af-mark);background: var(--af-success);}.status.error .swatch{background: var(--af-danger);}`]}willUpdate(e){if(e.has("open")&&this.open){const t=this.store.value.frame(this.deviceId)?.info;this.name=t?.name??"",this.mat=t?.mat_percent??0,this.status="idle"}}disconnectedCallback(){super.disconnectedCallback(),window.clearTimeout(this.timer),window.clearTimeout(this.statusTimer)}queue(e,t){this.pending={...this.pending,...e},window.clearTimeout(this.timer),this.timer=window.setTimeout(()=>{this.flush()},t)}async flush(){const e=this.pending;if(this.pending={},!!Object.keys(e).length){try{await this.store.value.actions.updateFrame(this.deviceId,e),this.status="saved",this.message=a("frames.settings.saved")}catch(t){this.status="error",this.message=a("frames.settings.failed",{reason:q(t)})}window.clearTimeout(this.statusTimer),this.status==="saved"&&(this.statusTimer=window.setTimeout(()=>this.status="idle",Aa))}}close(){this.timer&&(window.clearTimeout(this.timer),this.flush()),$(this,"af-preview",null),$(this,"af-close")}renderRoomPicker(e){const t=this.store.value.state.home;if(t.areas.length===0)return c;const s=(l,d)=>r`<af-list-item radio density="compact" ?selected=${e===l} @af-activate=${()=>this.queue({area_id:l},0)}>${d}</af-list-item>`,i=new Set(t.floors.map(l=>l.floor_id)),o=[...t.floors.map(l=>({name:l.name,areas:t.areas.filter(d=>d.floor_id===l.floor_id)})),{name:"",areas:t.areas.filter(l=>!l.floor_id||!i.has(l.floor_id))}].filter(l=>l.areas.length>0);return r`<div class="group">
      <span class="label">${a("frames.settings.room")}</span>
      <div class="rooms" role="radiogroup" aria-label=${a("frames.settings.room")}>
        ${s(null,a("frames.settings.noRoom"))}
        ${o.map(l=>r`${l.name?r`<span class="floor">${l.name}</span>`:c}${l.areas.map(d=>s(d.area_id,d.name))}`)}
      </div>
    </div>`}render(){const e=this.store.value.frame(this.deviceId)?.info;return e?r`<af-sheet ?open=${this.open} heading=${a("frames.settings.title")} @af-close=${t=>{t.stopPropagation(),this.close()}}>
      <af-help slot="header-actions" topic="help.frame.settings" about=${a("frames.settings.title")}></af-help>
      <div class="form">
        <af-field
          label=${a("frames.settings.name")}
          placeholder=${e.name}
          helper=${a("frames.settings.nameHelper")}
          .value=${this.name}
          @af-input=${t=>{this.name=t.detail,t.detail.trim()&&this.queue({name:t.detail.trim()},Ne)}}
        ></af-field>
        ${this.renderRoomPicker(e.area_id??null)}
        <div class="group">
          <span class="label">${a("frames.orientation")}</span>
          <af-segmented
            label=${a("frames.orientation")}
            .options=${at()}
            value=${X(e.mounting)}
            @af-change=${t=>this.queue({orientation:t.detail},0)}
          ></af-segmented>
          <span class="helper">${a("frames.orientation.helper")}</span>
        </div>
        <div class="group">
          <af-switch
            label=${a("frames.settings.flipped")}
            ?checked=${e.mounting===90||e.mounting===180}
            @af-change=${()=>this.queue({mounting:st(e.mounting)},0)}
          ></af-switch>
          <span class="helper">${a("frames.settings.flippedHelper")} <af-help topic="help.frame.upsideDown" about=${a("frames.settings.flipped")}></af-help></span>
        </div>
        <af-slider
          label=${a("frames.settings.mat")}
          min="0"
          max="20"
          step="1"
          default-value="0"
          .value=${this.mat}
          .format=${t=>K(t)}
          @af-input=${t=>{this.mat=t.detail,$(this,"af-preview",{mat:t.detail}),this.queue({mat_percent:t.detail},Ne)}}
        ></af-slider>
        <div class="group">
          <span class="label">${a("frames.settings.background")}</span>
          <af-segmented
            label=${a("frames.settings.background")}
            .options=${Be.map(t=>({id:t,label:a(`frames.settings.background.${t}`)}))}
            value=${Be.includes(e.contain_background)?e.contain_background:"blur"}
            @af-change=${t=>this.queue({contain_background:t.detail},0)}
          ></af-segmented>
          <span class="helper">${a("frames.settings.backgroundHelper")}</span>
        </div>
        <div class="status ${this.status==="idle"?"":"on"} ${this.status==="error"?"error":""}" role="status" aria-live="polite">
          ${this.status==="idle"?c:r`<span class="swatch"></span><span>${this.message}</span>`}
        </div>
      </div>
    </af-sheet>`:c}};h([w({attribute:"device-id"})],B.prototype,"deviceId",void 0);h([w({type:Boolean,reflect:true})],B.prototype,"open",void 0);h([g()],B.prototype,"name",void 0);h([g()],B.prototype,"mat",void 0);h([g()],B.prototype,"status",void 0);h([g()],B.prototype,"message",void 0);B=h([E("af-frame-settings")],B);var Z=n=>!!n.status&&!n.status?.reported&&!n.current_url;function Ia(n,e,t){const s=n.status,i=s?.online,o=s?.battery,l=typeof o=="number"&&i!==false?te(o):"ok",d=s?pt(n,t):false,f=s?a("frames.checkedAt",{time:j(s.observed_at)}):"",p=[D(e,"online_status")&&typeof i=="boolean"?r`<span class="fact ${i?"":"bad"}"
          ><i class="sq" style="--swatch:${i?"var(--af-success)":"var(--af-danger)"}"></i>${i?a("frame.online"):a("frame.offline")}</span
        >`:null,f?r`<span class="fact ${d&&i!==false?"warn":""}">${f}</span>`:null,Y(n)&&typeof o=="number"&&!Z(n)?r`<span class="fact ${l==="ok"?"":l}" title=${a("frame.battery",{percent:K(o)})}
          ><af-icon name=${ke(o)} size="18"></af-icon>${K(o)}</span
        >`:null].filter(v=>v!==null),u=r`<af-help topic="help.frames.states"></af-help>`,m=p.pop();return r`<div class="facts">${p}${m?r`<span class="fact-tail">${m}${u}</span>`:u}</div>`}var Oa=C`.facts{display: flex;flex-wrap: wrap;align-items: center;gap: var(--af-space-1) var(--af-space-5);margin-top: var(--af-space-2);font: var(--af-type-ui);font-weight: var(--af-weight-regular);color: var(--af-text-2);font-variant-numeric: tabular-nums;}.one .facts{gap: var(--af-space-1) var(--af-space-3);font: var(--af-type-meta);}.fact, .fact-tail{display: inline-flex;align-items: center;gap: var(--af-space-2);}.fact-tail{white-space: nowrap;}.fact.bad, .fact.low{color: var(--af-danger-text);}.fact.warn{color: var(--af-warning-text);}`;function Ke(n){return n.phase==="failed"||n.phase==="unconfirmed"?3:Ye.has(n.phase)?1:2}var Fa=8,Ta=N.sweep,He=(n,e)=>[n.size_class_set?"":a("frames.sizeAssumed"),mt(L(n),e)?a("frames.scaleRaisedOne"):""].filter(Boolean).join(". "),$e=900,J=600,Ca=420,Ra=19;function it(n){n.classList.toggle("fade-start",n.scrollLeft>0),n.classList.toggle("fade-end",n.scrollLeft+n.clientWidth<n.scrollWidth-1)}function Ea(n){const e=n.querySelector("[aria-current=page]");if(e){const t=n.getBoundingClientRect(),s=e.getBoundingClientRect();s.left<t.left?n.scrollLeft+=s.left-t.left:s.right>t.right&&(n.scrollLeft+=s.right-t.right)}it(n)}var _=class extends P{constructor(...e){super(...e),this.deviceId="",this.basePath="",this.album={status:"loading"},this.battery=null,this.batteryAt=0,this.batteryKey="",this.batteryDone="",this.morphFrom=null,this.holding=false,this.shownDevice="",this.pickerOpen=false,this.showsOpen=false,this.pickerTemporary=false,this.settingsOpen=false,this.deleteOpen=false,this.deleting=false,this.busy="",this.previewMat=null,this.turning=false,this.settled=false,this.settleFor="",this.flipping=false,this.width=0,this.frameWidth=0,this.resize=new ResizeObserver(([t])=>{const s=t?.contentRect.width??0;s!==this.width&&(this.width=s)}),this.store=new U(this),this.tick=new Ge(this),this.size=new lt(this),this.albumKey="",this.albumSignedAt=0,this.shownOrientation="",this.shownMounting=-1,this.flipShown=-1,this.toolbarSig="",this.announced="",this.onKey=t=>{t.key!=="Escape"||t.defaultPrevented||this.pickerOpen||this.settingsOpen||this.deleteOpen||t.composedPath().some(s=>s instanceof HTMLElement&&(/^(INPUT|TEXTAREA|SELECT)$/.test(s.tagName)||s.tagName==="AF-MENU"||s.getAttribute("role")==="dialog"))||!this.inFront()||!this.store.value.frame(this.deviceId)||$(this,"af-navigate",`${this.basePath}/frames`)}}static{this.styles=[M,Oa,_e,ct,ue,C`:host{display: block;min-width: 0;container-type: inline-size;}a{color: inherit;}.detail{min-height: var(--_fill, 0px);}.detail.wide{display: grid;grid-template-columns: minmax(0, 7fr) minmax(0, 5fr);align-items: start;min-height: calc(var(--_fill, 0px) + var(--af-dock-h, 0px));margin-bottom: calc(-1 * var(--af-dock-h, 0px));}.wide .stage-col{position: sticky;top: 0;display: flex;flex-direction: column;height: var(--_fill, 100vh);min-height: var(--af-stage-min-h);padding: var(--af-space-6) var(--af-space-8) var(--af-space-6) var(--fr-inline);}.holding.wide .side > :not(.nav-row), .holding.one > :not(.top):not(.control-dock){opacity: 0;}.wide .side{align-self: stretch;min-width: 0;padding: var(--af-space-6) var(--fr-inline) calc(var(--af-space-16) + var(--af-dock-h, 0px)) var(--af-space-10);background: var(--af-surface-ground);box-shadow: calc(-1 * var(--af-line-w)) 0 0 var(--af-line);}.stage{position: relative;flex: 1;display: flex;flex-direction: column;align-items: center;justify-content: center;min-height: 0;}.stage af-frame{--af-frame-w: var(--frame-w, 60%);}.caption{text-align: center;padding: var(--af-space-3) 0 var(--af-space-4);}.picture{margin: 0;font: var(--af-type-picture-lg);text-wrap: balance;}.source{margin: 0;font: var(--af-type-ui);font-weight: var(--af-weight-regular);color: var(--af-text-2);}.meta{font: var(--af-type-meta);color: var(--af-text-2);}.caption .meta{margin-top: var(--af-space-1);}.flip{display: flex;flex-wrap: wrap;align-items: center;justify-content: center;gap: 0 var(--af-space-1);margin-top: var(--af-space-2);font: var(--af-type-meta);color: var(--af-text-2);}.control-dock{display: flex;justify-content: center;}.control{display: flex;align-items: center;gap: var(--af-space-1);max-width: 100%;padding: var(--af-space-1);background: var(--af-surface-raised);border-radius: var(--af-radius-md);box-shadow: var(--af-shadow-float);}.control .sep{flex: none;width: var(--af-line-w);height: var(--af-icon-lg);margin: 0 var(--af-space-1);background: var(--af-line);}.control af-help{margin-inline-end: var(--af-space-1);}.pos.pending{visibility: hidden;}.pos{min-width: var(--af-counter-w);padding: 0 var(--af-space-1);text-align: center;font: var(--af-type-ui);color: var(--af-text-2);font-variant-numeric: tabular-nums;white-space: nowrap;}.detail.one{display: flex;flex-direction: column;}.one .top{padding: var(--af-space-4) var(--fr-inline) 0;}.one .stage{margin-top: var(--af-space-4);}.one .body{padding: 0 var(--fr-inline) var(--af-space-12);}.one .control-dock{position: sticky;bottom: 0;z-index: var(--af-z-sticky);margin-top: var(--af-space-4);padding: var(--af-space-2) var(--fr-inline) calc(var(--af-space-2) + var(--af-safe-bottom));background: var(--af-surface-ground);box-shadow: 0 calc(-1 * var(--af-line-w)) 0 var(--af-line);}.one .control-dock:focus-within{z-index: var(--af-z-sheet);}.one .control{width: 100%;gap: 0;padding: 0;background: none;box-shadow: none;}.one .control :is(.pick, .edit){flex: none;}.one .control .sep{margin: 0;}.one .pos{flex: 1 0 auto;min-width: max-content;padding: 0;}.one .control:not(:has(.pos)) :is(.pick, .edit) + .sep{margin-left: auto;}.nav-row{display: flex;align-items: center;justify-content: space-between;gap: var(--af-space-3);min-height: var(--af-target-min);}.back{display: inline-flex;align-items: center;gap: var(--af-space-1);min-height: var(--af-target-min);margin-inline-start: calc(-1 * var(--af-space-3));padding: 0 var(--af-space-3);border-radius: var(--af-radius-sm);font: var(--af-type-ui);color: var(--af-text-2);text-decoration: none;transition: color var(--af-dur-fast) var(--af-ease-std), background-color var(--af-dur-fast) var(--af-ease-std);}@media (hover: hover){.back:hover{background: var(--af-hover);}}.back:active{background: var(--af-pressed);}.back af-icon{margin-inline-start: calc(-1 * var(--af-chevron-blank) * var(--af-icon-px, var(--af-icon-size)));transition: transform var(--af-dur-fast) var(--af-ease-out);}.back:hover af-icon{transform: translateX(calc(-1 * var(--af-space-0)));}.switcher{display: flex;align-items: center;gap: var(--af-space-1);min-width: 0;margin-left: auto;overflow-x: auto;overflow-y: hidden;--af-focus-offset: calc(-1 * var(--af-rule-w));}.switcher > af-tooltip{flex: none;}.one .switcher{justify-content: flex-start;margin-left: 0;}.mini{position: relative;display: grid;place-items: center;width: var(--af-target-min);height: var(--af-target-min);border-radius: var(--af-radius-sm);transition: background-color var(--af-dur-fast) var(--af-ease-std);}.mini:hover{background: var(--af-hover);}.mini:active{background: var(--af-pressed);}.mini af-frame{pointer-events: none;}.mini[aria-current="page"]::after{content: "";position: absolute;left: var(--af-space-2);right: var(--af-space-2);bottom: var(--af-line-w);height: var(--af-rule-w);background: var(--af-selected-rule);}.one .mini{place-items: center start;}.one .mini .mark{right: auto;left: var(--af-space-1);}.mini .mark{position: absolute;top: var(--af-space-1);right: var(--af-space-1);width: var(--af-mark);height: var(--af-mark);background: var(--swatch);box-shadow: 0 0 0 var(--af-rule-w) var(--af-surface-ground);}.dev{padding-top: var(--af-space-4);}.one .dev{padding-top: var(--af-space-2);}h1{margin: 0;font: var(--af-type-page);overflow-wrap: anywhere;}.one .about{margin: var(--af-space-1) 0 0;font: var(--af-type-meta);color: var(--af-text-2);}.one .below{margin-top: var(--af-space-3);font: var(--af-type-meta);color: var(--af-text-2);}.one .below .hangs{margin: 0;font: inherit;}.hangs, .where{margin: var(--af-space-1) 0 0;font: var(--af-type-ui);font-weight: var(--af-weight-regular);color: var(--af-text-2);}.inline-link{color: var(--af-text);text-decoration: underline;text-decoration-color: var(--af-line-strong);text-underline-offset: var(--af-underline-offset);transition: var(--af-state-transition);}@media (hover: hover){.inline-link:hover{text-decoration-color: currentColor;}}.one af-empty.never{margin-inline: var(--fr-inline);}af-empty.never{min-height: 0;padding: var(--af-space-6) 0 0;align-content: start;justify-content: start;}.notices{display: flex;flex-direction: column;margin-top: var(--af-info-flow);}.notices:empty{display: none;}.one .notices{margin: var(--af-info-flow) var(--fr-inline) 0;}.notices af-ticket{width: 100%;border: var(--af-border);border-radius: var(--af-radius-md);overflow: clip;}.more-jobs-list{padding-block-end: var(--af-space-2);}`,ya]}connectedCallback(){super.connectedCallback(),window.addEventListener("keydown",this.onKey),this.resize.observe(this);const e=Ae(this);e&&(this.mainObserver=new ResizeObserver(()=>{const t=parseFloat(getComputedStyle(e).paddingBottom)||0;this.style.setProperty("--_fill",`${Math.max(0,e.clientHeight-t)}px`)}),this.mainObserver.observe(e))}disconnectedCallback(){super.disconnectedCallback(),window.removeEventListener("keydown",this.onKey),this.announceBack(""),this.resize.disconnect(),this.stageObserver?.disconnect(),this.mainObserver?.disconnect()}willUpdate(e){if(e.has("route")&&this.route?.query.shows==="edit"&&this.store.value.state.isAdmin&&(this.showsOpen=true),e.has("deviceId")&&this.deviceId!==this.settleFor&&this.settled&&this.hasUpdated){this.settleFor=this.deviceId,this.morphFrom=this.stageBoxes(),this.holding=true;const t=this.deviceId;setTimeout(()=>{this.deviceId===t&&(this.holding=false)},Ta)}else if(e.has("deviceId")&&this.deviceId!==this.settleFor){this.settleFor=this.deviceId,this.settled=false;const t=this.deviceId;requestAnimationFrame(()=>setTimeout(()=>{this.deviceId===t&&(this.settled=true)}))}}loadBattery(e){if(!Y(e))return;const t=this.deviceId,s=`${t}|${e.status?.battery}|${new Date().toDateString()}`;s!==this.batteryKey&&(this.batteryKey.startsWith(`${t}|`)||(this.battery=null),this.batteryKey=s,this.store.value.actions.batteryRuntime(t).then(i=>{s===this.batteryKey&&(this.batteryDone=s,this.battery=i,this.batteryAt=Date.now())},()=>{s===this.batteryKey&&(this.batteryDone=s,this.battery=null,this.requestUpdate())}))}updated(e){const t=this.store.value.frame(this.deviceId);if(!t)return;this.loadBattery(t),this.holding&&(!Y(t)||this.batteryDone===this.batteryKey)&&(this.holding=false);const s=e;s.has("holding")&&s.get("holding")&&!this.holding&&this.fadeFacts();const i=`${this.deviceId}|${t.status?.reported?.object_key??""}|${this.store.value.state.appAuthFailed}`,o=this.store.value.state.signedAt;i!==this.albumKey?(i.startsWith(`${this.albumKey.split("|")[0]}|`)||(this.album={status:"loading"}),this.albumKey=i,this.albumSignedAt=o,this.loadAlbum(t)):o!==this.albumSignedAt&&(this.albumSignedAt=o,this.album.status==="ready"&&this.loadAlbum(t,false));const l=this.renderRoot.querySelector(".stage");l&&l!==this.observedStage&&(this.observedStage=l,this.stageObserver?.disconnect(),this.stageObserver=new ResizeObserver(()=>this.fitFrame()),this.stageObserver.observe(l)),this.fitFrame();for(const p of this.renderRoot.querySelectorAll(".switcher"))p.dataset.shown!==this.deviceId&&(p.dataset.shown=this.deviceId,Ea(p));this.morphFrom&&!this.isUpdatePending&&(this.morph(this.morphFrom),this.morphFrom=null);const d=X(t.info.mounting),f=this.shownDevice===this.deviceId;this.shownDevice=this.deviceId,f&&this.shownOrientation&&d!==this.shownOrientation?this.playTurn(d):f&&this.shownMounting>=0&&t.info.mounting!==this.shownMounting&&t.info.mounting!==this.flipShown&&this.playFlip(),this.shownOrientation=d,t.info.mounting===this.flipShown&&(this.flipShown=-1),this.shownMounting=t.info.mounting,this.syncToolbar(t)}syncToolbar(e){const t=this.size.value==="narrow",s=t?{title:e.info.name,actions:[]}:null,i=ga(s);i!==this.toolbarSig&&(this.toolbarSig=i,$(this,va,s)),this.announceBack(t?e.info.name:"")}announceBack(e){if(e===this.announced)return;const t=s=>window.dispatchEvent(new CustomEvent(ba,{detail:s}));this.announced&&t({title:this.announced,href:null}),this.announced=e,e&&t({title:e,href:`${this.basePath}/frames`,label:a("frames.missing.back")})}inFront(){let e=this;for(;e;){if(e instanceof HTMLElement&&e.inert)return false;e=e.parentNode??(e instanceof ShadowRoot?e.host:null)}return this.isConnected}async playFlip(){const e=this.renderRoot.querySelector(".stage af-frame");if(e){if(ne()){await re(e,[{opacity:0},{opacity:1}],{duration:N.base,easing:W.std});return}await re(e,[{transform:`rotate(-180deg) scale(${Se.select})`},{transform:"none"}],{duration:N.sweep,easing:W.out})}}async flip(){const e=this.store.value,t=e.frame(this.deviceId);if(!t||this.flipping)return;const s=st(t.info.mounting);this.flipping=true,this.flipShown=s,this.playFlip();try{await e.actions.updateFrame(this.deviceId,{mounting:s})}catch(i){this.flipShown=-1,this.playFlip(),e.toast(a("frames.settings.failed",{reason:q(i)}),{tone:"red"})}finally{this.flipping=false}}stageRoom(){const e=globalThis.innerHeight||800;return this.width>0&&this.width<J?this.store.value.dockDeliveries().some(t=>t.device_id===this.deviceId)?Math.min(e*.32,260):Math.min(e*.45,380):Math.min(e*.52,440)}fitFrame(){const e=this.observedStage,t=this.store.value,s=t.frame(this.deviceId);if(!e||!s)return;const i=le(t.state.frames),o=this.width<$e,l=e.querySelector(".caption")?.offsetHeight??0,d=o?this.stageRoom():Math.max(0,e.clientHeight-l),f=Math.min(e.clientWidth*(o?.86:.84),d*(o?.94:.88),Ra*Wt),p=Ie(L(s.info),f,i),u=Math.max(0,Math.floor(Xe(L(s.info)).w*p));u&&Math.abs(u-this.frameWidth)>=1&&(this.frameWidth=u)}stageBoxes(){const e=this.renderRoot.querySelector(".stage"),t=new Set([e?.querySelector("af-frame"),e?.querySelector(".caption"),this.renderRoot.querySelector(".control-dock")]);for(let s=e?.nextElementSibling;s;s=s.nextElementSibling)t.add(s);return new Map([...t].filter(s=>!!s).map(s=>[s,s.getBoundingClientRect()]))}morph(e){if(!ne())for(const[t,s]of e){if(!t.isConnected)continue;const i=t.getBoundingClientRect();if(i.width<1||i.height<1)continue;const o=t.localName==="af-frame",l=o?s.width/i.width:1,d=o?s.height/i.height:1,f=s.left-i.left,p=s.top-i.top;if(Math.abs(f)<1&&Math.abs(p)<1&&Math.abs(l-1)<.01&&Math.abs(d-1)<.01)continue;const u=`${We(f,p)} scale(${l}, ${d})`;xe(t,[{transform:u,transformOrigin:"0 0"},{transform:"none",transformOrigin:"0 0"}],{duration:N.slow,easing:W.out})}}fadeFacts(){if(!ne())for(const e of this.renderRoot.querySelectorAll(".wide .side > :not(.nav-row), .detail.one > :not(.top):not(.control-dock)"))xe(e,dt,{duration:N.base,easing:W.std})}async playTurn(e){const t=this.renderRoot.querySelector(".stage af-frame");if(t){if(ne()){await re(t,[{opacity:0},{opacity:1}],{duration:N.base,easing:W.std});return}await re(t,[{transform:`rotate(${e==="landscape"?-90:90}deg) scale(${Se.select})`},{transform:"none"}],{duration:N.sweep,easing:W.out})}}async savePhysical(e){const t=this.store.value;try{await t.actions.updateFrame(this.deviceId,e)}catch(s){t.toast(a("frames.settings.failed",{reason:q(s)}),{tone:"red"})}}async setOrientation(e){const t=this.store.value;this.turning=true;try{await t.actions.updateFrame(this.deviceId,{orientation:e})}catch(s){t.toast(a("frames.settings.failed",{reason:q(s)}),{tone:"red"})}finally{this.turning=false}}async loadAlbum(e,t=true){const s=this.store.value;if(!D(e.info,"album_list"))return;if(s.state.appAuthFailed){this.album={status:"error",code:"app_auth_failed"};return}const i=this.deviceId;try{const o=await s.actions.frameAlbum(i,t);i===this.deviceId&&(this.album={status:"ready",entries:o.entries,capacity:o.capacity})}catch(o){i===this.deviceId&&t&&(this.album={status:"error",code:o instanceof Ve?o.code:"unknown"})}}retryAlbum(){const e=this.store.value.frame(this.deviceId);e&&(this.album={status:"loading"},this.loadAlbum(e))}async command(e){this.busy=e;try{await this.store.value.actions.frameCommand(this.deviceId,e)}catch(t){this.store.value.toast(a("frames.commandFailed",{reason:q(t)}),{tone:"red"})}finally{this.busy=""}}go(e){return t=>ie(t,this,e)}async onMenu(e,t){const s=this.store.value;switch(e){case"help":window.open(ft("help.frame.more"),"_blank","noopener,noreferrer");break;case"temporary":this.pickerTemporary=true,this.pickerOpen=true;break;case"rotation":{const i=Re(this.deviceId,s.state.places,s.state.rotations);if(!i)break;try{await s.actions.setRotationEnabled(i.id,!i.enabled)}catch(o){s.toast(a("frames.commandFailed",{reason:q(o)}),{tone:"red"})}break}case"download":if(t.current_url){const i=document.createElement("a");i.href=t.current_url,i.download=`${t.current_title??t.info.name}.jpg`,i.click()}break;case"shows":this.showsOpen=true;break;case"settings":this.settingsOpen=true;break;case"delete":this.deleteOpen=true}}oldestOnFrame(){if(this.album.status==="ready")return this.album.entries.reduce((e,t)=>!e||t.image_index<e.image_index?t:e,void 0)}async confirmDelete(){const e=this.store.value;this.deleting=true;try{await e.actions.deleteOnFrame(this.deviceId,"oldest"),this.deleteOpen=false,e.toast(a("frames.delete.done"),{tone:"green"}),this.retryAlbum()}catch(t){e.toast(a("frames.delete.failed",{reason:q(t)}),{tone:"red"})}finally{this.deleting=false}}renderWhere(e){const t=this.store.value.state.home,s=t.areas.find(d=>d.area_id===e.area_id),i=s?.floor_id?t.floors.find(d=>d.floor_id===s.floor_id):void 0,o=(e.label_ids??[]).map(d=>t.labels.find(f=>f.label_id===d)?.name).filter(Boolean),l=[s?i?a("frames.detail.where",{room:s.name,floor:i.name}):s.name:"",...o].filter(Boolean).join(", ");return l?r`<p class="where">${l}</p>`:c}renderSwitcher(){const e=this.store.value,t=e.house().flat;if(t.length<2)return c;const s=le(e.state.frames),i=o=>L(o.info);return r`<nav class="switcher no-scrollbar fade-x" aria-label=${a("frames.switcher")} @scroll=${o=>it(o.currentTarget)}>
      ${ee(t,o=>o.info.device_id,o=>{const l=o.info.device_id,d=`${this.basePath}/frames/${encodeURIComponent(l)}`,f=X(o.info.mounting),p=o.status?.online===false,u=e.activeDelivery(l),m=p?"var(--af-danger)":u?"var(--af-sending)":"";return r`<af-tooltip text=${o.info.name}>
            <a class="mini ${f}" href=${d} aria-label=${o.info.name} aria-current=${l===this.deviceId?"page":"false"} @click=${this.go(d)}>
              <af-frame orientation=${f} gen=${i(o).gen} size=${i(o).size} color=${i(o).color} .scale=${Ie(i(o),36,s)} src=${o.current_url??""} avg-color=${o.avg_color??""} state=${o.status?p||o.current_url?"idle":"empty":"loading"} .sweep=${false} .arrival=${Oe(e.lastDelivery(l),o.confirm_stats,this.tick.now)}></af-frame>
              ${m?r`<i class="mark" style="--swatch:${m}" aria-hidden="true"></i>`:c}
            </a>
          </af-tooltip>`})}
    </nav>`}renderBack(){const e=`${this.basePath}/frames`;return r`<a class="back" href=${e} @click=${this.go(e)}><af-icon name="previous" size="18"></af-icon>${a("nav.frames")}</a>`}hangsOf(e){const t=this.store.value,s=Ht(e.device_id,t.state.places),i=s.length===0&&Lt(e.device_id,t.state.places).length>0,o=a(`frames.orientation.${X(e.mounting)}`),l=s.map((d,f)=>{const p=`${this.basePath}/wall/${d.id}`,u=f===0?"":f===s.length-1?` ${a("frames.and")} `:", ";return r`${u}<a class="inline-link" href=${p} @click=${this.go(p)}>${d.name}</a>`});return s.length?r`${a("frames.hangs",{how:o,n:s.length})} ${l}`:i?o:a("frames.hangs.none",{how:o})}renderHangs(e){const t=He(e,le(this.store.value.state.frames));return r`<p class="below">${t?`${t}. `:c}<span class="hangs">${this.hangsOf(e)}</span></p>`}renderDev(e){const t=this.store.value,s=e.info,i=this.width<$e,o=He(s,le(t.state.frames));return r`<header class="dev">
      <h1 class=${this.size.value==="narrow"?"sr-only":""}>${t.frameName(s.device_id)}</h1>
      ${this.renderWhere(s)}
      ${i?c:r`<p class="phys">${Me(s)}${o?`. ${o}`:""}</p>`}
      ${Ia(e,s,this.tick.now)}
      ${i?r`<p class="about">${Me(s)} <af-help topic="help.frame.detail"></af-help></p>`:r`<p class="hangs">${this.hangsOf(s)} <af-help topic="help.frame.detail"></af-help></p>`}
    </header>`}recheckCost(){const e=this.store.value,t=e.state.usage,s=Math.max(0,t.share-t.used_today);return e.budgetExhausted()?de():a("frames.recheck.cost",{left:T(s),share:T(t.share)})}renderRecheck(){return r`<af-button class="recheck-btn" size="sm" variant="secondary" icon="rotate" ?disabled=${this.store.value.budgetExhausted()} ?loading=${this.busy==="recheck"} @click=${()=>{this.command("recheck")}}
      >${a("action.recheck")}</af-button
    >`}renderBattery(e){const t=e.info,s=this.battery,i=s?.runtime,o=e.status?.battery;if(!Y(e)||typeof o!="number"||!i||this.batteryKey.split("|")[0]!==this.deviceId)return c;const l=this.batteryAt,d=te(o),f=Mt(i),p=Ot(i),u=Ct(t.generation),m=this.store.value.state.sleep.frames.find(b=>b.device_id===t.device_id),v=m&&m.skipped_7d>0?$t(m,t.generation,new Date(l)):null,y=t.generation===1||t.generation===2?a(`frames.bat.vendor${t.generation}`):null;return r`<section class="sec battery" aria-label=${a("frames.bat.title")} data-number=${i.status==="estimate"||i.status==="lower_bound"?"1":c}>
      <div class="sec-head"><h2 class="section-heading">${a("frames.bat.detail")} <af-help topic="help.battery" about=${a("frames.bat.detail")}></af-help></h2></div>
      <div class="bat-figure">
        <span class="bat-pct ${d==="ok"?"":d}"><af-icon name=${ke(o)} size="20"></af-icon>${K(o)}</span>
        <p class="bat-head ${he(i)?"soon":""}">${he(i)?r`<i class="sq soon"></i>${a("frames.bat.soon")} `:c}${Je(i,t.generation,l)}</p>
        ${f?r`<p class="bat-small">${f}</p>`:c}
        ${p?r`<p class="bat-small">${p}</p>`:c}
      </div>
      <af-battery-chart .reply=${s} .now=${l}></af-battery-chart>
      <af-battery-what-if .rows=${s?.what_if??[]} name=${t.name}></af-battery-what-if>
      ${v?r`<p class="bat-small">${v}</p>`:c}
      <af-disclosure heading=${a("frames.bat.more")}>
        <div class="bat-more">
          ${y&&u?r`<p class="bat-small">${y} <a class="inline-link" href=${u} target="_blank" rel="noopener">${a("frames.bat.source")}</a> <af-help topic="help.battery.vendor"></af-help></p>`:c}
          ${t.generation===1?r`<p class="bat-small">${a("frames.bat.charge1")} <a class="inline-link" href=${Pt} target="_blank" rel="noopener">${a("frames.bat.source")}</a></p>`:c}
          <p class="bat-small">${a("frames.bat.trigger")} <af-help topic="help.battery.trigger"></af-help></p>
        </div>
      </af-disclosure>
    </section>`}renderNever(e){if(!Z(e)||e.status?.online===false)return c;const t=e.info;return r`<af-empty class="never" headline=${a("frames.noImage.title")} text=${a("frames.noImage.text",{frame:t.name})}>
      ${D(t,"upload")?r`<af-button
            variant="primary"
            icon="send"
            ?disabled=${this.store.value.budgetExhausted()}
            disabled-reason=${de()}
            @click=${()=>{this.pickerTemporary=false,this.pickerOpen=true}}
            >${a("frames.noImage.action")}</af-button
          >`:c}
    </af-empty>`}renderNotices(e){const t=this.store.value,s=e.info,i=e.status,o=[];if(i?.online===false?o.push(r`<af-notice tone="danger" text=${a("frames.notice.offline",{time:j(i.observed_at)})} help="help.frame.offline" detail=${this.recheckCost()}>${this.renderRecheck()}</af-notice>`):Y(e)&&typeof i?.battery=="number"&&te(i.battery)!=="ok"&&o.push(r`<af-notice class="low-battery" tone=${te(i.battery)==="low"?"danger":"warning"} text=${a("frames.notice.lowBattery",{name:s.name})}></af-notice>`),e.temporary){const p=e.temporary.restores_title?a("frames.notice.temporary",{time:j(e.temporary.until),title:e.temporary.restores_title}):a("frames.notice.temporaryNoTitle",{time:j(e.temporary.until)});o.push(r`<af-notice class="temporary" tone="neutral" text=${p}>
        <af-button size="sm" variant="secondary" ?loading=${this.busy==="restore"} @click=${()=>{this.command("restore")}}>${a("frames.notice.restore")}</af-button>
        <af-help topic="help.send.temporary" about=${a("term.temporary")}></af-help>
      </af-notice>`)}e.schedule_paused&&o.push(r`<af-notice class="schedule-paused" tone="neutral" text=${a("frames.notice.schedulePaused",{time:j(e.schedule_paused.until)})}>
        ${t.state.isAdmin?r`<af-button size="sm" variant="secondary" ?loading=${this.busy==="resume_schedule"} @click=${()=>{this.command("resume_schedule")}}>${a("frames.notice.resumeSchedule")}</af-button>`:c}
        <af-help topic="help.schedules.paused"></af-help>
      </af-notice>`),i?.reported&&e.reported_may_lag&&i.online!==false&&o.push(r`<af-notice tone="neutral" text=${a("frame.mayLag.text")} help="help.frame.mayLag" detail=${this.recheckCost()}>${this.renderRecheck()}</af-notice>`);const l=[...t.dockDeliveries().filter(p=>p.device_id===s.device_id)].sort((p,u)=>Ke(u)-Ke(p)),d=p=>r`<af-ticket flat no-frame .delivery=${p}></af-ticket><af-help text topic=${xt(p.phase,p.error)}></af-help>`,f=l.slice(1);return r`<div class="notices flow" aria-live="polite">${o}${l[0]?d(l[0]):c}${f.length>0?r`<af-disclosure class="more-jobs" heading=${a("frames.moreJobs",{n:f.length})}
            ><div class="more-jobs-list flow">${ee(f,p=>p.id,d)}</div></af-disclosure
          >`:c}</div>`}renderSource(e){if(!e.status?.reported&&!e.current_url)return a("frame.noImage");const t=qt(this.basePath,e);return t?r`<a class="inline-link" href=${t} @click=${this.go(t)}>${a("frames.appImage")}</a>`:a("frames.appImage")}renderStage(e,t){const s=this.store.value,i=e.info,o=e.status,l=o?o.online===false?"offline":e.current_url?"idle":"empty":"loading";return r`<div class="stage">
        <af-frame
          shadow
          style=${this.frameWidth?`--frame-w:${this.frameWidth}px`:""}
          orientation=${X(i.mounting)}
          gen=${L(i).gen}
          size=${L(i).size}
          color=${L(i).color}
          src=${e.current_url??""}
          avg-color=${e.avg_color??""}
          alt=${t??""}
          .mat=${this.previewMat??i.mat_percent}
          state=${l}
          .arrival=${Oe(s.lastDelivery(i.device_id),e.confirm_stats,this.tick.now)}
        ></af-frame>
      <div class="caption">
        ${t?r`<p class="picture">${t}</p>`:Z(e)&&o?.online!==false?c:r`<p class="source">${this.renderSource(e)}</p>`}
        ${o?.reported&&e.reported_may_lag?c:o?.reported?.shown_since?r`<div class="meta">${a("frame.showingSince",{time:j(o.reported.shown_since)})}</div>`:o?.reported?r`<div class="meta">${a("phase.shown.label")}</div>`:c}
        ${s.state.isAdmin?r`<div class="flip">
              <span>${a("frames.flip.ask")}</span>
              <af-button class="flip-btn" size="sm" variant="quiet" icon="rotate" ?loading=${this.flipping} aria-label=${a("frames.flip.label",{name:i.name})} @click=${()=>{this.flip()}}
                >${a("frames.flip")}</af-button
              >
            </div>`:c}
      </div>
      </div>`}renderControl(e,t){const s=e.info,i=D(s,"upload"),o=D(s,"next_previous"),l=e.current_image_id??Xt(this.store.value.state.deliveries,s.device_id);if(!i&&!o&&!l&&t.length===0)return c;const d=e.status?.online===false,f=this.album.status==="ready"?Ut(this.album.entries):null,p=!f&&this.album.status==="loading"&&D(s,"album_list")&&!this.store.value.state.appAuthFailed,u=this.store.value.budgetExhausted(),m=[],v=this.width>0&&this.width<Ca;if(i&&!(Z(e)&&!d)&&m.push(r`<af-button
        class="pick"
        variant="primary"
        icon="library"
        ?disabled=${u}
        disabled-reason=${de()}
        @click=${()=>{this.pickerTemporary=false,this.pickerOpen=true}}
        >${a(this.width>0&&this.width<J?"frames.control.pickShort":"frame.pickImage")}</af-button
      >`),l){const y=()=>$(this,"af-navigate",_t(this.basePath,l,{for:[s.device_id],return:"frame"}));m.push(v?r`<af-icon-button class="edit" icon="edit" label=${a("frames.control.edit")} @click=${y}></af-icon-button>`:r`<af-button
        class="edit"
        icon="edit"
        @click=${y}
        >${a("frames.control.edit")}</af-button
      >`)}if(o){const y=d||this.busy!=="";m.push(r`${m.length?r`<span class="sep"></span>`:c}
        <af-icon-button icon="previous" label=${a("frames.previous")} ?disabled=${y} @click=${()=>{this.command("previous")}}></af-icon-button>
        ${f?r`<span class="pos" aria-live="polite">${a(this.width<J?"frames.control.positionShort":"frames.control.position",{n:T(f.n),of:T(f.of)})}</span>`:p?r`<span class="pos pending" aria-hidden="true">${a(this.width<J?"frames.control.positionShort":"frames.control.position",{n:T(1),of:T(1)})}</span>`:c}
        <af-icon-button icon="next" label=${a("frames.next")} ?disabled=${y} @click=${()=>{this.command("next")}}></af-icon-button>
        ${this.width>0&&this.width<J?c:r`<af-help topic="help.frame.nextPrevious"></af-help>`}`)}return t.length&&m.push(r`${m.length?r`<span class="sep"></span>`:c}
        <af-menu .items=${t} label=${a("action.more")} placement="top-end" @af-select=${y=>{this.onMenu(y.detail.id,e)}}>
          <af-icon-button slot="trigger" icon="more" label=${a("action.more")}></af-icon-button>
        </af-menu>`),m.length===0?c:r`<div class="control-dock"><div class="control" role="toolbar" aria-label=${a("frames.control",{name:s.name})}>${m}</div></div>`}renderSections(e,t,s){const i=this.store.value,o=e.info,l=i.state.isAdmin,d=X(o.mounting),f=L(o),p=i.state.usage.by_device?.[o.device_id],u=e.status,m=`${this.basePath}/activity/${o.device_id}`,v=Z(e),y=v&&this.album.status==="ready"&&this.album.entries.length===0?r`<af-empty class="slots" tier="section" headline=${a("frames.noImage.slots",{max:T(this.album.capacity)})}></af-empty>`:c;return r`
      <af-frame-shows device-id=${this.deviceId} base-path=${this.basePath} .frameAlbumCount=${this.album.status==="ready"?this.album.entries.length:null} @af-edit=${()=>this.showsOpen=true}></af-frame-shows>
      ${D(o,"album_list")?r`<section class="sec">
            <af-frame-album
              .load=${this.album}
              orientation=${d}
              ?gen1=${o.capabilities.upload_joins_rotation==="unsupported"}
              ?admin=${l}
              settings-href=${this.basePath}/settings
              @af-retry=${()=>this.retryAlbum()}
            ></af-frame-album>
            ${y}
          </section>`:c}
      <section class="sec">
        <div class="sec-head">
          <h2 class="section-heading">${a("frames.history")} <af-help topic="help.frame.history" about=${a("frames.history")}></af-help></h2>
          ${t.length||s?r`<af-button class="more-link" variant="link" href=${m} @click=${this.go(m)}>${a("frames.showAll")}</af-button>`:c}
        </div>
        ${t.length?r`<div class="rows">${ee(t,b=>b.id,b=>r`<af-activity-row compact .delivery=${b}></af-activity-row>`)}</div>`:r`<af-empty tier="section" headline=${s?a("frames.history.onTicket"):v?a("frames.noImage.history",{frame:o.name}):a("frames.history.empty")}></af-empty>`}
      </section>
      <section class="sec physical">
        <div class="sec-head"><h2 class="section-heading">${a("frames.physical.title")} <af-help topic="help.frame.size" about=${a("frames.physical.title")}></af-help></h2></div>
        <af-frame-physical
          .info=${o}
          ?readonly=${!l}
          @af-patch=${b=>{this.savePhysical(b.detail)}}
        ></af-frame-physical>
      </section>
      ${l?r`<section class="sec">
            <div class="sec-head"><h2 class="section-heading">${a("frames.orientation")} <af-help topic="help.frame.orientation" about=${a("frames.orientation")}></af-help></h2></div>
              <div class="orient-row orient">
                <af-segmented
                  label=${a("frames.orientation")}
                  aria-busy=${String(this.turning)}
                  .options=${at()}
                  value=${d}
                  @af-change=${b=>{this.setOrientation(b.detail)}}
                ></af-segmented>
                <p class="orient-help">${a("frames.orientation.helper")}</p>
              </div>
          </section>`:c}
      <!-- the device data is a section of its own: the disclosure's hairline is its divider -->
      <af-disclosure class="sec-row data-disclosure" variant="row" heading=${a("frames.data.title")}>
        <div class="data">
          <dl>
            <dt>${a("frames.data.model")}</dt><dd>${o.model}</dd>
            ${o.generation?r`<dt>${a("frames.data.generation")}</dt><dd>${o.generation}</dd>`:c}
            ${D(o,"firmware")&&(u?.firmware??o.firmware)?r`<dt>${a("frames.data.firmware")}</dt><dd>${u?.firmware??o.firmware}</dd>`:c}
            <dt>${a("frames.data.resolution")}</dt><dd>${zt(o.mounting)}</dd>
            <dt>${a("frames.data.mounting")}</dt><dd>${a("frames.data.mountingValue",{orientation:a(`frames.orientation.${d}`),degrees:o.mounting})}</dd>
            <dt>${a("frames.size")}</dt><dd>${ma(f.size)}${o.size_class_set?"":`, ${a("frames.sizeAssumedShort")}`}</dd>
            <dt>${a("frames.frame")}</dt><dd>${ua(f.gen,f.color)}</dd>
            <dt>${a("frames.data.mat")}</dt><dd>${K(o.mat_percent)}</dd>
            ${typeof p=="number"?r`<dt>${a("frames.data.requests")}</dt><dd>${T(p)}</dd>`:c}
            <dt>${a("frames.data.id")}</dt>
            <dd class="id">${o.device_id}
              <af-icon-button size="sm" icon="copy" label=${a("action.copy")} @click=${async()=>{const b=await Yt(o.device_id);i.toast(b?a("frames.data.copied"):a("activity.copyFailed"),{tone:b?"green":"red"})}}></af-icon-button>
            </dd>
          </dl>
          <div class="data-links">
            <af-button variant="link" trailing-icon="external" href="/config/integrations/integration/artframe_studio" @click=${this.go("/config/integrations/integration/artframe_studio")}
              >${a("frames.data.openHa")}</af-button
            >
            <af-help text topic="help.frame.deviceData" about=${a("frames.data.title")}></af-help>
            <af-help text topic="help.automation.entities">${a("frames.data.entities")}</af-help>
          </div>
        </div>
      </af-disclosure>`}render(){const e=this.store.value,t=e.frame(this.deviceId);if(!t)return r`<af-empty headline=${a("frames.missing.title")} text=${a("frames.missing.text")}>
        <af-button variant="primary" @click=${()=>$(this,"af-navigate",`${this.basePath}/frames`)}>${a("frames.missing.back")}</af-button>
      </af-empty>`;const s=t.info,i=e.state.isAdmin,o=Re(s.device_id,e.state.places,e.state.rotations),l=e.dockDeliveries().some(F=>F.device_id===s.device_id&&!Ye.has(F.phase)),d=()=>this.settled?this.renderSections(t,jt(e.state.deliveries,s.device_id,Fa),l):c,f=this.album.status==="ready"?this.album.entries.find(F=>F.on_frame)?.title:null,p=t.current_title??(D(s,"gallery_titles")?f:null)??null,u=Kt(s,i,e.state.appAuthFailed),m=this.deleteOpen?this.oldestOnFrame():void 0,v=[];D(s,"upload")&&v.push({id:"temporary",label:a("frames.menu.temporary"),icon:"timer"}),o&&v.push({id:"rotation",label:o.enabled?a("frames.menu.pause"):a("frames.menu.resume"),icon:o.enabled?"pause":"play"}),t.current_url&&v.push({id:"download",label:a("frames.menu.download"),icon:"download"}),i&&v.push({id:"shows",label:a("shows.menu"),icon:"schedules"}),i&&v.push({id:"settings",label:a("frames.menu.settings"),icon:"settings"}),u.available&&v.push({id:"delete",label:a("frames.menu.delete"),icon:"trash",destructive:true}),v.length&&v.push({id:"help",label:a("frames.menu.help"),icon:"question"});const y=this.width>=$e,b=this.renderSwitcher(),S=this.size.value==="narrow",z=S&&b===c?c:r`<div class="nav-row">${S?c:this.renderBack()}${b}</div>`,R=y?r`<div class="detail wide surround ${this.holding?"holding":""}">
          <section class="stage-col">
            <div class="nav-row">${this.renderBack()}</div>
            ${this.renderStage(t,p)}
            ${this.renderControl(t,v)}
          </section>
          <section class="side">
            <div class="nav-row">${this.renderSwitcher()}</div>
            ${this.renderDev(t)}
            ${this.renderNever(t)}
            ${this.renderNotices(t)}
            ${this.renderBattery(t)}
            ${d()}
          </section>
        </div>`:r`<div class="detail one ${this.holding?"holding":""}">
          <div class="top surround">
            ${z}
            ${this.renderDev(t)}
            ${this.renderStage(t,p)}
            ${this.renderHangs(t.info)}
          </div>
          ${this.renderNever(t)}
          ${this.renderNotices(t)}
          ${this.renderBattery(t)}
          ${this.renderControl(t,v)}
          <div class="body">${d()}</div>
        </div>`;return r`${R}
      ${i?r`<af-shows-editor
            device-id=${this.deviceId}
            base-path=${this.basePath}
            .frameAlbumCount=${this.album.status==="ready"?this.album.entries.length:null}
            ?open=${this.showsOpen}
            @af-close=${()=>this.showsOpen=false}
            @af-navigate=${()=>this.showsOpen=false}
          ></af-shows-editor>`:c}
      <af-frame-picker device-id=${this.deviceId} ?open=${this.pickerOpen} ?temporary=${this.pickerTemporary} @af-close=${()=>this.pickerOpen=false}></af-frame-picker>
      ${i?r`<af-frame-settings
            device-id=${this.deviceId}
            ?open=${this.settingsOpen}
            @af-close=${()=>{this.settingsOpen=false,this.previewMat=null}}
            @af-preview=${F=>this.previewMat=F.detail?.mat??null}
          ></af-frame-settings>`:c}
      <af-confirm
        ?open=${this.deleteOpen}
        ?busy=${this.deleting}
        heading=${a("frames.delete.title",{frame:s.name})}
        text=${a("frames.delete.text")}
        confirm-label=${a("frames.delete.confirm")}
        @af-cancel=${()=>this.deleteOpen=false}
        @af-confirm=${()=>{this.confirmDelete()}}
      >
        <af-help text topic="help.frame.deleteOldest"></af-help>
        ${m?r`<div class="doomed">
              <af-image src=${m.proxied_thumb_url} alt="" eager></af-image>
              <div class="doomed-text">
                <div class="doomed-title">${m.title??a("common.untitled")}</div>
                <div class="doomed-saved"><af-icon name="check" size="16"></af-icon>${a("frames.delete.saved")}</div>
              </div>
            </div>`:c}
      </af-confirm>
    `}};h([w({attribute:"device-id"})],_.prototype,"deviceId",void 0);h([w({attribute:"base-path"})],_.prototype,"basePath",void 0);h([g()],_.prototype,"album",void 0);h([g()],_.prototype,"battery",void 0);h([g()],_.prototype,"batteryAt",void 0);h([g()],_.prototype,"holding",void 0);h([g()],_.prototype,"pickerOpen",void 0);h([g()],_.prototype,"showsOpen",void 0);h([w({attribute:false})],_.prototype,"route",void 0);h([g()],_.prototype,"pickerTemporary",void 0);h([g()],_.prototype,"settingsOpen",void 0);h([g()],_.prototype,"deleteOpen",void 0);h([g()],_.prototype,"deleting",void 0);h([g()],_.prototype,"busy",void 0);h([g()],_.prototype,"previewMat",void 0);h([g()],_.prototype,"turning",void 0);h([g()],_.prototype,"settled",void 0);h([g()],_.prototype,"flipping",void 0);h([g()],_.prototype,"width",void 0);h([g()],_.prototype,"frameWidth",void 0);_=h([E("af-frame-detail")],_);var se=class extends P{constructor(...e){super(...e),this.rows=[],this.now=0,this.basePath="",this.pos=t=>`--_x:${G(t).toFixed(4)}`}static{this.styles=[M,ue,C`:host{display: block;min-width: 0;container-type: inline-size;}section{margin-top: var(--af-space-10);}.head{display: flex;flex-wrap: wrap;align-items: baseline;justify-content: space-between;gap: var(--af-space-1) var(--af-space-6);margin: 0 0 var(--af-space-3);padding-bottom: var(--af-space-2);border-bottom: var(--af-border);}h2{margin: 0;font: var(--af-type-section);}.legend{display: flex;flex-wrap: wrap;gap: var(--af-space-1) var(--af-space-4);margin: 0;font: var(--af-type-caption);color: var(--af-text-2);}.legend span{display: inline-flex;align-items: center;gap: var(--af-space-2);}.legend i{display: inline-block;width: var(--af-space-6);border-top: var(--af-space-1) solid var(--af-text);}.legend i.dot{border-top: var(--af-rule-w) dotted var(--af-text-2);}.legend i.tk, .legend i.cm{width: 0;height: var(--af-space-3);border-top: 0;border-left: var(--af-rule-w) solid var(--af-text);}.legend i.cm{border-left-color: var(--af-text-2);}.summary{display: flex;align-items: baseline;gap: var(--af-space-2);max-width: var(--af-measure);margin: 0 0 var(--af-space-4);font: var(--af-type-body);text-wrap: pretty;}.sq.soon{--swatch: var(--af-warning);outline: var(--af-line-w) solid var(--af-warning-edge);align-self: center;}.row{display: grid;grid-template-columns: minmax(0, 1fr) var(--af-space-16) minmax(0, 2fr);grid-template-areas: "name pct track" ". . cap";align-items: center;gap: var(--af-space-1) var(--af-space-4);padding: var(--af-space-1) 0;}.row.bare{grid-template-columns: minmax(0, 1fr) auto;grid-template-areas: "name pct" "cap cap";}@container (width < 600px){.row{grid-template-columns: minmax(0, 1fr) auto;grid-template-areas: "name pct" "track track" "cap cap";}}.nm{grid-area: name;display: flex;flex-direction: column;min-width: 0;overflow-wrap: anywhere;}.nm b{font: var(--af-type-ui-strong);}.nm span{font: var(--af-type-meta);color: var(--af-text-3);}.pc{grid-area: pct;display: inline-flex;align-items: center;gap: var(--af-space-1);font: var(--af-type-ui-strong);font-variant-numeric: tabular-nums;}.pc.warn{color: var(--af-warning-text);}.pc.low{color: var(--af-danger-text);}.cap{grid-area: cap;margin: 0;font: var(--af-type-meta);color: var(--af-text-2);text-wrap: pretty;}.cap.soon{color: var(--af-warning-text);}.cap .sq{--swatch: var(--af-warning);outline: var(--af-line-w) solid var(--af-warning-edge);margin-right: var(--af-space-1);vertical-align: baseline;}.track{grid-area: track;position: relative;height: var(--af-space-6);min-width: 0;}.track > *{position: absolute;left: calc(var(--_x, 0) * 100%);}.base{left: 0;right: 0;top: 50%;border-top: var(--af-border);}.gl{top: 0;bottom: 0;border-left: var(--af-border);}.solid{left: 0;top: calc(50% - var(--af-space-0));width: calc(var(--_x) * 100%);height: var(--af-space-1);background: var(--af-text);}.solid.held{background: var(--af-text-3);}.range{top: 50%;width: calc(var(--_w) * 100%);border-top: var(--af-rule-w) dotted var(--af-text-2);}.tick{top: calc(50% - var(--af-space-2));height: var(--af-space-4);border-left: var(--af-rule-w) solid var(--af-text);}.capmark{top: calc(50% - var(--af-space-2));height: var(--af-space-4);border-left: var(--af-rule-w) solid var(--af-text-2);}.today{left: 0;top: 0;bottom: 0;border-left: var(--af-rule-w) solid var(--af-text);}.ring{left: 0;top: calc(50% - var(--af-mark-lg) / 2);width: var(--af-mark-lg);height: var(--af-mark-lg);border: var(--af-rule-w) solid var(--af-line-strong);border-radius: var(--af-radius-round);}.rows{margin-inline: calc(-1 * var(--af-row-inset));}.axis{display: grid;grid-template-columns: minmax(0, 1fr) var(--af-space-16) minmax(0, 2fr);gap: var(--af-space-4);}.axis .track{grid-column: 3;height: var(--af-space-5);}@container (width < 600px){.axis{grid-template-columns: minmax(0, 1fr);}.axis .track{grid-column: 1;}}.ax{top: 0;translate: -50% 0;font: var(--af-type-tick);color: var(--af-text-3);white-space: nowrap;}.ax.first{translate: 0 0;}.ax.end{translate: -100% 0;}@container (width < 600px){.ax.minor{display: none;}}`]}renderTrack(e){const t=e.runtime,s=Te.slice(1).map(d=>r`<span class="gl" style=${this.pos(d.days)}></span>`);let i;const o=Rt(e.gen),l=t.low;if(t.status==="estimate"&&!t.capped&&l!==null&&t.high!==null){const d=(G(t.high)-G(l)).toFixed(4);i=r`<span class="solid" style=${this.pos(l)}></span
        ><span class="range" style="${this.pos(l)};--_w:${d}"></span><span class="tick" style=${this.pos(t.days??l)}></span><span class="today"></span>`}else if(l!==null&&o!==null&&(t.status==="estimate"||t.status==="lower_bound"||t.status==="stale")){const d=l<o?(G(o)-G(l)).toFixed(4):null;i=r`<span class="solid ${t.status==="stale"?"held":""}" style=${this.pos(l)}></span>
        ${d?r`<span class="range" style="${this.pos(l)};--_w:${d}"></span>`:c}<span class="capmark" style=${this.pos(o)}></span><span class="today"></span>`}else l!==null&&(t.status==="estimate"||t.status==="lower_bound"||t.status==="stale")?i=r`<span class="solid ${t.status==="stale"?"held":""}" style=${this.pos(l)}></span><span class="today"></span>`:i=r`<span class="ring"></span>`;return r`<div class="track" aria-hidden="true"><span class="base"></span>${s}${i}</div>`}renderAxis(){const e=Te.filter(t=>t.label!==null);return r`<af-list-item static density="compact" aria-hidden="true"><div class="axis">
      <div class="track">
        ${e.map((t,s)=>{const i=["ax",s===0?"first":"",s===e.length-1?"end":"",[7,91.3,365].includes(t.days)?"minor":""].join(" ");return r`<span class=${i} style=${this.pos(t.days)}>${a(`frames.bat.${t.label}`)}</span>`})}
      </div>
    </div></af-list-item>`}renderRow(e,t=true,s=true){const i=e.runtime,o=Ce(i,e.gen,this.now),l=he(i),d=e.level===null?"ok":te(e.level),f=`${this.basePath}/frames/${encodeURIComponent(e.deviceId)}`;return r`<af-list-item href=${f} aria-label=${Tt(e.name,e.level,Je(i,e.gen,this.now))} @click=${p=>ie(p,this,f)}>
      <div class="row ${t?"":"bare"}">
        <span class="nm"><b>${e.name}</b></span>
        ${e.level===null?c:r`<span class="pc ${d==="ok"?"":d}"><af-icon name=${ke(e.level)} size="16"></af-icon>${K(e.level)}</span>`}
        ${t?this.renderTrack(e):c}
        ${s?r`<p class="cap ${l?"soon":""}">${l?r`<i class="sq"></i>${a("frames.bat.soon")} `:c}${o}</p>`:c}
      </div>
    </af-list-item>`}render(){if(this.rows.length===0)return c;const e=[...this.rows].sort((l,d)=>Fe(l.runtime)-Fe(d.runtime)),t=e[0]!==void 0&&he(e[0].runtime),s=e.some(l=>l.runtime.low!==null&&["estimate","lower_bound","stale"].includes(l.runtime.status)),i=new Set(e.map(l=>Ce(l.runtime,l.gen,this.now))),o=!s&&e.length>1&&i.size===1?[...i][0]??null:null;return r`<section aria-labelledby="akkus">
      <div class="head">
        <h2 id="akkus">${a("frames.bat.title")} <af-help topic="help.battery" about=${a("frames.bat.title")}></af-help></h2>
        ${s?r`<p class="legend">
          <span><i></i>${a("frames.bat.legSolid")}</span><span><i class="dot"></i>${a("frames.bat.legRange")}</span
          ><span><i class="tk"></i>${a("frames.bat.legTick")}</span><span><i class="cm"></i>${a("frames.bat.legCap")}</span>
        </p>`:c}
      </div>
      <p class="summary">${t?r`<i class="sq soon"></i>`:c}<span>${o??Et(this.rows,this.now)}</span></p>
      <div class="rows">${s?this.renderAxis():c}${e.map(l=>this.renderRow(l,s,o===null))}</div>
    </section>`}};h([w({attribute:false})],se.prototype,"rows",void 0);h([w({type:Number})],se.prototype,"now",void 0);h([w({attribute:"base-path"})],se.prototype,"basePath",void 0);se=h([E("af-battery-overview")],se);var Pa=C`:host{display: block;min-width: 0;}:host([layout="side"]){position: sticky;top: var(--af-space-6);}.panel{display: flex;flex-direction: column;min-height: 0;background: var(--af-surface-raised);border: var(--af-border);border-radius: var(--af-radius-md);}:host([layout="side"]) .panel{max-height: max(var(--af-popover-max), var(--_avail, var(--af-stage-min-h)));}.panel[data-drop="over"]{outline: var(--af-border-drop);outline-offset: calc(-1 * var(--af-rule-w));}.head{display: grid;grid-template-columns: minmax(0, 1fr);gap: var(--af-space-1);padding: var(--af-card-pad) var(--af-card-pad) 0;}.title-row{display: flex;align-items: center;gap: var(--af-space-3);min-height: var(--af-control-h-sm);}h2{flex: 1;min-width: 0;margin: 0;font: var(--af-type-section);}.hint{margin: 0;font: var(--af-type-meta);color: var(--af-text-2);text-wrap: pretty;}.hint.warning{color: var(--af-warning-text);}.tools{display: flex;align-items: center;min-height: var(--af-field-h);margin-top: var(--af-space-2);}.tools > *{flex: 1;min-width: 0;}.body{flex: 1 1 auto;min-height: 0;overflow-y: auto;overscroll-behavior: contain;padding: var(--af-space-4) var(--af-card-pad) var(--af-card-pad);scrollbar-width: thin;}.grid{display: grid;grid-template-columns: repeat(auto-fill, minmax(var(--af-frame-mini), 1fr));gap: var(--af-space-4) var(--af-space-3);align-items: start;}:host([layout="strip"]) .body{overflow: auto hidden;scroll-snap-type: x proximity;scroll-padding-inline: var(--af-card-pad);}:host([layout="strip"]) .grid{grid-template-columns: none;grid-auto-flow: column;grid-auto-columns: var(--af-frame-mini);}:host([layout="strip"]) .cell{scroll-snap-align: start;}.cell{position: relative;min-width: 0;--_ratio: 1 / 1;}.tile{cursor: grab;touch-action: manipulation;user-select: none;-webkit-user-select: none;-webkit-touch-callout: none;}.enlarge{position: absolute;top: var(--af-space-1);right: var(--af-space-1);--af-icon-button-radius: var(--af-radius-round);opacity: 0;transition: opacity var(--af-dur-state) var(--af-ease-state);}.cell:hover .enlarge, .cell:focus-within .enlarge{opacity: 1;}@media (hover: none){.enlarge{opacity: 1;}}.tile[disabled]{cursor: not-allowed;}.line{display: block;overflow: hidden;white-space: nowrap;text-overflow: ellipsis;font: var(--af-type-meta);color: var(--af-text-3);}.line.titled{font: var(--af-type-ui-strong);color: var(--af-text);}.on{position: absolute;inset: 0 0 auto;aspect-ratio: var(--_ratio);display: flex;align-items: flex-end;padding: var(--af-space-1);pointer-events: none;}.mark{display: inline-flex;align-items: center;gap: var(--af-space-1);height: var(--af-chip-height);max-width: 100%;padding: 0 calc(var(--af-space-1) + var(--af-space-0));border-radius: var(--af-radius-xs);background: var(--af-on-image-scrim);color: var(--af-on-image);font: var(--af-type-caption);line-height: var(--af-chip-height);white-space: nowrap;overflow: hidden;text-overflow: ellipsis;}.mark af-frame{flex: none;}.sk{display: grid;gap: var(--af-space-2);}.sk af-skeleton:first-child{--af-skeleton-ratio: var(--_ratio);--af-skeleton-h: auto;}.sentinel{width: var(--af-line-w);height: var(--af-line-w);}.state{padding: var(--af-space-4) var(--af-card-pad) var(--af-card-pad);}.state af-inline-error{flex-direction: column;align-items: flex-start;}.upload{margin-top: var(--af-space-3);}`,Ma=56,Ue=n=>n?.shadowRoot?.querySelector("button, a")??null,V=class extends P{constructor(...e){super(...e),this.items=[],this.start=0,this.index=0,this.swipeX=null,this.close=()=>{$(this,"tray-preview-close",void 0)},this.pick=()=>{const t=this.items[this.index];t&&$(this,"tray-preview-pick",{image:t.image})},this.onKeydown=t=>{if(t.key==="Escape")t.preventDefault(),t.stopPropagation(),this.close();else if(t.key==="ArrowLeft"||t.key==="ArrowRight")t.preventDefault(),this.step(t.key==="ArrowLeft"?-1:1);else if(t.key==="Tab"){const s=[...this.renderRoot.querySelectorAll("af-icon-button, af-button")].filter(o=>!o.hasAttribute("disabled")),i=s.indexOf(this.renderRoot.activeElement);(t.shiftKey?i<=0:i===s.length-1)&&s.length&&(t.preventDefault(),Ue(s[t.shiftKey?s.length-1:0])?.focus())}},this.onScrimClick=t=>{t.target.matches(".scrim, .stage")&&this.close()},this.onPointerDown=t=>{this.swipeX=t.pointerType==="mouse"?null:t.clientX},this.onPointerUp=t=>{if(this.swipeX==null)return;const s=t.clientX-this.swipeX;this.swipeX=null,Math.abs(s)>=Ma&&this.step(s<0?1:-1)}}static{this.styles=[M,C`:host{display: contents;}.layer{position: fixed;inset: 0;z-index: var(--af-z-dialog);display: grid;grid-template: minmax(0, 1fr) / minmax(0, 1fr);width: 100%;height: 100%;max-width: none;max-height: none;margin: 0;padding: 0;border: 0;overflow: hidden;background: var(--af-viewer-ground);color: var(--af-on-image);outline: none;animation: preview-in var(--af-dur-base) var(--af-ease-out) both;}@keyframes preview-in{from{opacity: 0;transform: scale(var(--af-dialog-scale));}}.scrim{display: grid;place-items: center;min-width: 0;min-height: 0;--_side: var(--af-space-16);padding: var(--af-space-12) var(--_side);}.stage{display: grid;place-items: center;min-width: 0;max-width: 100%;touch-action: pan-y;}.figure{display: grid;gap: var(--af-space-3);width: min-content;max-width: 100%;}img{display: block;justify-self: center;max-width: calc(100vw - 2 * var(--_side));max-height: calc(100dvh - 2 * var(--af-space-12) - var(--af-space-16));object-fit: contain;border-radius: var(--af-radius-xs);box-shadow: var(--af-shadow-float);-webkit-user-drag: none;user-select: none;}.bar{display: flex;align-items: center;gap: var(--af-space-4);justify-content: space-between;min-width: 0;contain: inline-size;}.caption{min-width: 0;display: grid;}.title, .source, .count{overflow: hidden;white-space: nowrap;text-overflow: ellipsis;}.title{font: var(--af-type-ui-strong);}.source, .count{font: var(--af-type-meta);opacity: var(--af-dim-stale);}.close{position: absolute;top: var(--af-space-3);right: var(--af-space-3);}.step{position: absolute;top: 50%;transform: translateY(-50%);}.step.prev{left: var(--af-space-3);}.step.next{right: var(--af-space-3);}@media (width < 600px){.scrim{--_side: var(--af-space-3);padding: var(--af-space-12) var(--_side) var(--af-space-3);}.figure{width: 100%;}.bar{flex-wrap: wrap;}.bar af-button{flex: 1 0 100%;}}@media (prefers-reduced-motion: reduce){.layer{animation: none;}}`]}willUpdate(e){e.has("start")&&(this.index=Math.min(Math.max(this.start,0),Math.max(this.items.length-1,0)))}firstUpdated(){const e=this.layer;e&&ht(e)&&e.showPopover(),e?.focus();const t=this.renderRoot.querySelector(".pick");t?.updateComplete.then(()=>Ue(t)?.focus())}step(e){const t=this.index+e;t>=0&&t<this.items.length&&(this.index=t)}updated(e){super.updated(e);for(const t of[this.items[this.index-1],this.items[this.index+1]])t&&(new Image().src=t.image.image_url)}render(){const e=this.items[this.index];if(!e)return c;const t=this.items.length-1;return r`<div class="layer" popover="manual" role="dialog" aria-modal="true" aria-label=${a("frames.preview.label")} tabindex="-1" @keydown=${this.onKeydown}>
      <af-icon-button class="close" tone="on-image" icon="close" label=${a("action.close")} shortcut="Esc" @click=${this.close}></af-icon-button>
      <af-icon-button class="step prev" tone="on-image" icon="previous" label=${a("lib.viewer.prev")} shortcut="←" ?disabled=${this.index<=0} @click=${()=>this.step(-1)}></af-icon-button>
      <af-icon-button class="step next" tone="on-image" icon="next" label=${a("lib.viewer.next")} shortcut="→" ?disabled=${this.index>=t} @click=${()=>this.step(1)}></af-icon-button>
      <div class="scrim" @click=${this.onScrimClick}>
        <div class="stage" @pointerdown=${this.onPointerDown} @pointerup=${this.onPointerUp} @pointercancel=${()=>this.swipeX=null}>
          <div class="figure">
            <img src=${e.image.image_url} alt=${e.title} draggable="false" />
            <div class="bar">
              <div class="caption">
                <span class="title">${e.title}</span>
                ${e.source?r`<span class="source">${e.source}</span>`:c}
                <span class="count">${a("frames.preview.position",{n:this.index+1,total:this.items.length})}</span>
              </div>
              <af-button class="pick" variant="primary" inverse @click=${this.pick}>${a("frames.preview.pick")}</af-button>
            </div>
          </div>
        </div>
      </div>
    </div>`}};h([w({attribute:false})],V.prototype,"items",void 0);h([w({type:Number})],V.prototype,"start",void 0);h([g()],V.prototype,"index",void 0);h([Q(".layer")],V.prototype,"layer",void 0);V=h([E("af-tray-preview")],V);var rt="recent",Da=864e5;function qa(n){const e=new Set(n.map(Gt));return e.size!==1?{css:"1 / 1",value:1}:e.has("landscape")?{css:"4 / 3",value:4/3}:{css:"3 / 4",value:.75}}function ot(n,e,t=fe()){const s=new Date(n),i=f=>new Date(f.getFullYear(),f.getMonth(),f.getDate()).getTime(),o=Math.round((i(new Date(e))-i(s))/Da);if(o<=0)return a("frames.tray.addedToday");if(o===1)return a("frames.tray.addedYesterday");const l=s.getFullYear()===new Date(e).getFullYear(),d=new Intl.DateTimeFormat(t==="de"?"de-DE":"en-GB",{day:"numeric",month:"short",...l?{}:{year:"numeric"}}).format(s);return a("frames.tray.addedOn",{date:d})}function nt(n,e,t,s){if(n.title?.trim())return{text:n.title.trim(),titled:true};const i=e.find(o=>n.albums.includes(o.id));if(i)return{text:a("frames.tray.inAlbum",{album:i.name}),titled:false};for(const o of n.origins??[]){const l=t(o.device_id);if(l)return{text:a("frames.tray.fromFrame",{frame:l}),titled:false}}return{text:ot(n.created_at,s),titled:false}}function za(n,e){return e.filter(t=>t.current_image_id===n.id)}function La(n,e,t,s){const i=nt(n,e,t,s);let o="";for(const l of n.origins??[]){const d=t(l.device_id);if(d){o=a("frames.tray.fromFrame",{frame:d});break}}return!o&&i.titled&&(o=ot(n.created_at,s)),{image:n,title:i.text,source:o===i.text?"":o}}var Na=16;function Ba(n){const e=L(n.info),t=Xe(e);return r`<af-frame
    aria-hidden="true"
    gen=${e.gen}
    size=${e.size}
    color=${e.color}
    orientation=${e.orientation}
    .scale=${Na/Math.max(t.w,t.h)}
    .sweep=${false}
  ></af-frame>`}function Ka(n){const{image:e,store:t}=n,s=nt(e,t.state.albums,f=>t.frame(f)?t.frameName(f):null,n.now),i=za(e,t.state.frames),o=i.map(f=>t.frameName(f.info.device_id)),l=s.titled?s.text:a("frames.tray.picture",{line:s.text}),d=[l,o.length?a("frames.tray.onFrames",{list:o.join(", ")}):""].filter(Boolean).join(", ");return r`<div class="cell" data-id=${e.id}>
    <af-thumb
      class="tile"
      pressed
      ?selected=${n.armed}
      ?disabled=${n.budget}
      ratio=${n.ratio.css}
      .image=${e}
      label=${a("frames.tray.send",{title:d})}
      @pointerdown=${n.onDown}
      @click=${n.onArm}
      @keydown=${{handleEvent:n.onKey,capture:true}}
      @dragstart=${f=>f.preventDefault()}
    >
      <span slot="caption" class="line ${s.titled?"titled":""}" data-title=${s.text}>${s.text}</span>
    </af-thumb>
    <af-icon-button
      class="enlarge"
      tone="on-image"
      size="sm"
      icon="fullscreen"
      label=${a("frames.tray.enlarge",{title:l})}
      @click=${f=>{f.stopPropagation(),n.onEnlarge()}}
      @pointerdown=${f=>f.stopPropagation()}
    ></af-icon-button>
    ${i.length?r`<span class="on" aria-hidden="true"><span class="mark">${Ba(i[0])}${o.length>1?`${o[0]} +${o.length-1}`:o[0]}</span></span>`:c}
  </div>`}function Ha(n,e,t,s){return r`${n?r`<af-button class="upload" variant="secondary" size="sm" icon="upload" ?loading=${e} loading-label=${a("picker.uploading")} @click=${t}
            >${a("frames.tray.empty.action")}</af-button
          >`:c}
    <input
      type="file"
      multiple
      hidden
      accept="image/jpeg,image/png,image/webp,image/heic,image/heif"
      @change=${i=>{const o=i.target;s([...o.files??[]]),o.value=""}}
    />`}function Ua(n,e){return r`<div class="body" aria-busy="true">
    <div class="grid" style="--_ratio:${n}">
      ${Array.from({length:e},()=>r`<div class="cell sk" aria-hidden="true"><af-skeleton></af-skeleton><af-skeleton line></af-skeleton></div>`)}
    </div>
  </div>`}function Wa(n){return r`<div class="state">
    <af-inline-error headline=${a("frames.tray.failed.title")} message=${a("frames.tray.failed.text")} retry-label=${a("frames.tray.failed.action")} @af-retry=${n}></af-inline-error>
  </div>`}function ja(n,e,t){return r`<lib-send ?open=${!!n} .images=${n?[n]:[]} .preselect=${[]} @lib-close=${e} @lib-sent=${e} @lib-schedule=${t}></lib-send>`}function Xa(n,e,t,s){const i=e==="recent"?t:n.library({view:"all"})?.total??null,o=[{id:rt,label:a("frames.tray.recent"),...i!=null?{count:i}:{}},...n.state.albums.map(l=>({id:l.id,label:l.name,count:l.image_ids.length}))];return r`<af-filter-register label=${a("frames.picker.albums")} hide-legend .options=${o} value=${e} @af-change=${l=>s(l.detail)}></af-filter-register>`}var Ya=n=>n?.shadowRoot?.querySelector("button")??null,A=class extends P{constructor(...e){super(...e),this.layout="side",this.armedId="",this.basePath="",this.album=rt,this.query="",this.searchOpen=false,this.uploading=false,this.fileOver=false,this.sendFor=null,this.sendLoaded=false,this.preview=null,this.store=new U(this),this.searchTimer=0,this.lastKey="",this.scroller=null,this.frame=0,this.onPageScroll=()=>{cancelAnimationFrame(this.frame),this.frame=requestAnimationFrame(()=>this.measure())},this.onKeydown=t=>{t.key!=="Escape"||!this.searchOpen||(t.preventDefault(),t.stopPropagation(),this.closeSearch(true))},this.openSearch=async()=>{this.searchOpen=true,await this.updateComplete,this.field?.focus()},this.onTileKey=(t,s)=>{if(t.key!=="Enter"||t.repeat||t.altKey||t.ctrlKey||t.metaKey||(t.preventDefault(),t.stopImmediatePropagation(),this.store.value.budgetExhausted()))return;const{direct:i}=kt(this.store.value.state.frames);if(i){$(this,"tray-send",{image:s,deviceId:i.info.device_id});return}this.store.value.state.frames.length&&(this.sendFor=s,this.sendLoaded||import("./lib-send-hWWviWYi.js").then(()=>this.sendLoaded=true))},this.onFileOver=t=>{this.store.value.state.isAdmin&&[...t.dataTransfer?.types??[]].includes("Files")&&(t.preventDefault(),this.fileOver=true)},this.onFileLeave=t=>{const s=t.currentTarget,i=s.getBoundingClientRect();t.clientX>i.left&&t.clientX<i.right&&t.clientY>i.top&&t.clientY<i.bottom||s.contains(t.relatedTarget)||(this.fileOver=false)},this.onFileDrop=t=>{this.fileOver=false,this.store.value.state.isAdmin&&[...t.dataTransfer?.types??[]].includes("Files")&&(t.preventDefault(),this.uploadFiles([...t.dataTransfer?.files??[]]))}}static{this.styles=[M,Pa]}get libraryQuery(){return{view:"all",album:this.album==="recent"?null:this.album,query:this.query}}connectedCallback(){super.connectedCallback(),this.addEventListener("keydown",this.onKeydown)}disconnectedCallback(){super.disconnectedCallback(),this.removeEventListener("keydown",this.onKeydown),this.observer?.disconnect(),this.sizeObserver?.disconnect(),this.scroller?.removeEventListener("scroll",this.onPageScroll),this.scroller=null,cancelAnimationFrame(this.frame),window.clearTimeout(this.searchTimer),this.drag?.abort()}firstUpdated(){this.scroller=Ae(this),this.scroller?.addEventListener("scroll",this.onPageScroll,{passive:true}),typeof ResizeObserver=="function"&&(this.sizeObserver=new ResizeObserver(this.onPageScroll),this.scroller&&this.sizeObserver.observe(this.scroller),this.sizeObserver.observe(this)),this.measure()}updated(e){super.updated(e);const t=JSON.stringify(this.libraryQuery);t!==this.lastKey&&(this.lastKey=t,this.store.value.loadLibrary(this.libraryQuery)),this.observer?.disconnect();const s=this.sentinel;s&&typeof IntersectionObserver=="function"&&(this.observer=new IntersectionObserver(i=>{const o=this.store.value.library(this.libraryQuery);i.some(l=>l.isIntersecting)&&o&&!o.done&&!o.loading&&this.store.value.loadLibrary(this.libraryQuery,true)}),this.observer.observe(s)),e.has("layout")&&this.measure()}measure(){const e=this.scroller;if(this.layout!=="side"||!e)return;const t=getComputedStyle(this),s=parseFloat(t.top)||0,i=e.getBoundingClientRect(),o=parseFloat(getComputedStyle(e).paddingBottom)||0,l=Math.max(this.getBoundingClientRect().top,i.top+s),d=this.parentElement?.getBoundingClientRect().bottom??Number.POSITIVE_INFINITY,f=Math.round(Math.min(i.bottom-o-s,d)-l);f>0&&this.style.setProperty("--_avail",`${f}px`)}closeSearch(e=false){window.clearTimeout(this.searchTimer),this.query="",this.searchOpen&&(this.searchOpen=false,e&&this.updateComplete.then(()=>this.searchToggle?.shadowRoot?.querySelector("button")?.focus()))}openPreview(e){const t=this.store.value,s=Date.now(),i=(t.library(this.libraryQuery)?.images??[]).map(l=>La(l,t.state.albums,d=>t.frame(d)?t.frameName(d):null,s)),o=i.findIndex(l=>l.image.id===e.id);o>=0&&(this.preview={items:i,start:o,opener:e.id})}closePreview(e=true){const t=this.preview?.opener;this.preview=null,!(!e||!t)&&this.updateComplete.then(()=>Ya(this.renderRoot.querySelector(`.cell[data-id="${CSS.escape(t)}"] .enlarge`))?.focus())}onTileDown(e,t,s){if(e.button!==0||this.store.value.budgetExhausted())return;const i=e.currentTarget;this.drag=gt({host:this.dragHost??this.renderRoot,down:e,picture:bt(t,s),source:()=>i.isConnected?ut(i):null,hit:(o,l)=>this.dropAt?.(o,l)??null,scrollers:()=>[this.scroller],onStart:()=>{$(this,"tray-arm",null),i.toggleAttribute("dragging",true)},onMove:(o,l,d)=>$(this,"tray-over",d?.id??""),onDrop:(o,l,d)=>{$(this,"tray-send",{image:t,deviceId:d.id})},onEnd:()=>{i.toggleAttribute("dragging",false),$(this,"tray-over",""),this.drag=void 0}})}async uploadFiles(e){if(!Qt(e).length||this.uploading)return;this.uploading=true;const t=this.store.value,s=await Vt(t,e,this.album==="recent"?null:this.album);this.uploading=false,s.length&&(t.invalidateLibrary(this.libraryQuery),this.lastKey="",this.requestUpdate())}renderTools(e){const t=this.store.value;return this.searchOpen?r`<af-field
        variant="search"
        label=${a("frames.picker.search")}
        placeholder=${a("frames.picker.search")}
        .value=${this.query}
        @af-input=${s=>{window.clearTimeout(this.searchTimer),this.searchTimer=window.setTimeout(()=>this.query=s.detail,220)}}
      ></af-field>`:Xa(t,this.album,e,s=>{this.album=s,$(this,"tray-arm",null)})}renderBody(e,t,s){const i=this.store.value,o=i.library(this.libraryQuery);if(!o||o.loading&&e.length===0)return Ua(t.css,this.layout==="side"?12:6);if(o.error&&e.length===0)return Wa(()=>{i.invalidateLibrary(this.libraryQuery),this.lastKey="",this.requestUpdate()});if(e.length===0)return this.query?r`<div class="state">
          <af-empty tier="section" headline=${a("frames.tray.noMatch",{query:this.query})}></af-empty>
          <af-button class="upload" size="sm" icon="close" @click=${()=>this.closeSearch(true)}>${a("frames.tray.clearSearch")}</af-button>
        </div>`:r`<div class="state">
        <af-empty tier="section" headline=${this.album==="recent"?a("frames.tray.emptyText"):a("frames.tray.emptyAlbum")}></af-empty>
        ${Ha(i.state.isAdmin,this.uploading,()=>this.fileInput?.click(),d=>{this.uploadFiles(d)})}
      </div>`;const l=Date.now();return r`<div class="body">
      <div class="grid" role="group" aria-label=${a("nav.library")} style="--_ratio:${t.css}">
        ${ee(e,d=>d.id,d=>Ka({image:d,ratio:t,budget:s,now:l,store:i,armed:this.armedId===d.id,onDown:f=>this.onTileDown(f,d,t.value),onKey:f=>this.onTileKey(f,d),onArm:()=>$(this,"tray-arm",this.armedId===d.id?null:d),onEnlarge:()=>this.openPreview(d)}))}
        ${o.done?c:r`<div class="sentinel" aria-hidden="true"></div>`}
      </div>
    </div>`}renderSend(){if(!this.sendLoaded)return c;const e=this.sendFor;return ja(e,()=>this.sendFor=null,()=>{this.sendFor=null,$(this,"af-navigate",`${this.basePath}/schedules`)})}renderPreview(){const e=this.preview;return e?r`<af-tray-preview
      .items=${e.items}
      .start=${e.start}
      @tray-preview-close=${()=>this.closePreview()}
      @tray-preview-pick=${t=>{this.closePreview(false),$(this,"tray-arm",t.detail.image)}}
    ></af-tray-preview>`:c}render(){const e=this.store.value,t=e.library(this.libraryQuery),s=t?.images??[],i=e.budgetExhausted(),o=qa(e.state.frames),l=`${this.basePath}/library`,d=this.album==="recent"&&!this.query&&!!t&&!t.loading&&!t.error&&s.length===0,f=i?de():a("frames.tray.hint");return r`<section class="panel" aria-label=${a("nav.library")} data-drop=${this.fileOver?"over":""} @dragover=${this.onFileOver} @dragleave=${this.onFileLeave} @drop=${this.onFileDrop}>
      <header class="head">
        <div class="title-row">
          <h2>${a("nav.library")}</h2>
          ${d?c:r`<af-button class="more" variant="link" href=${l} @click=${p=>ie(p,this,l)}>${a("frames.showAll")}</af-button>
                  <af-icon-button
                    class="search-toggle"
                    size="sm"
                    icon=${this.searchOpen?"close":"search"}
                    label=${this.searchOpen?a("action.close"):a("frames.tray.searchOpen")}
                    @click=${()=>this.searchOpen?this.closeSearch(true):void this.openSearch()}
                  ></af-icon-button>`}
        </div>
        ${d&&!i?c:r`<p class="hint ${i?"warning":""}">${f}</p>`}
        ${d?c:r`<div class="tools">${this.renderTools(t?.total??null)}</div>`}
      </header>
      ${this.renderBody(s,o,i)} ${this.renderSend()} ${this.renderPreview()}
    </section>`}};h([w({reflect:true})],A.prototype,"layout",void 0);h([w({attribute:"armed-id"})],A.prototype,"armedId",void 0);h([w({attribute:false})],A.prototype,"dropAt",void 0);h([w({attribute:false})],A.prototype,"dragHost",void 0);h([w({attribute:"base-path"})],A.prototype,"basePath",void 0);h([g()],A.prototype,"album",void 0);h([g()],A.prototype,"query",void 0);h([g()],A.prototype,"searchOpen",void 0);h([g()],A.prototype,"uploading",void 0);h([g()],A.prototype,"fileOver",void 0);h([g()],A.prototype,"sendFor",void 0);h([g()],A.prototype,"sendLoaded",void 0);h([g()],A.prototype,"preview",void 0);h([Q(".sentinel")],A.prototype,"sentinel",void 0);h([Q("af-field")],A.prototype,"field",void 0);h([Q(".search-toggle")],A.prototype,"searchToggle",void 0);h([Q("input[type=file]")],A.prototype,"fileInput",void 0);A=h([E("af-frames-tray")],A);var I=class extends P{constructor(...e){super(...e),this.basePath="",this.pickFor="",this.pickOpen=false,this.reloading=false,this.searching=false,this.narrow=false,this.wide=false,this.side=false,this.armed=null,this.dropOn="",this.store=new U(this),this.rects=new Map,this.rectsWidth=0,this.order="",this.battery=new Map,this.batteryAt=0,this.batteryKey="",this.onKey=t=>{t.key==="Escape"&&(this.armed||this.trayEl?.drag)&&(this.armed=null,this.endDrag())}}static{this.styles=[M,ue,wt,C`:host{display: block;min-width: 0;}.page{display: flex;flex-direction: column;min-height: var(--_fill, 0px);}.assumed{margin: var(--af-space-2) 0 0;max-width: var(--af-measure);font: var(--af-type-body);color: var(--af-text-2);text-wrap: pretty;}.col{padding-inline: var(--fr-inline);}.wall{overflow-x: clip;flex: 1 0 auto;display: flex;flex-direction: column;padding: var(--af-page-top) 0 var(--af-page-end);}:host([narrow]) .wall{padding: var(--af-space-4) 0 var(--af-page-end);}.head af-page-header{margin-bottom: 0;}.head-action{margin-top: var(--af-space-3);}.board{display: grid;grid-template-columns: minmax(0, 1fr);gap: 0 var(--af-space-12);align-items: start;padding-top: var(--af-space-6);}:host([side]) .board.with-tray{grid-template-columns: minmax(0, 1fr) clamp(var(--af-popover-max), 30%, var(--af-side-sheet));grid-template-rows: auto 1fr;column-gap: var(--af-space-10);}:host([side]) .board.with-tray > af-frames-tray{grid-column: 2;grid-row: 1 / span 2;}:host([side]) .board.with-tray > af-battery-overview{grid-column: 1;grid-row: 2;}af-frames-tray[layout="strip"]{margin-top: var(--af-space-10);}.armed .board{padding-bottom: var(--af-space-16);}:host([narrow]) .board{padding-top: var(--af-space-2);}.house{min-width: 0;}.floors{display: flex;flex-wrap: wrap;align-items: flex-start;gap: var(--af-space-10) var(--af-space-12);min-width: 0;}:host([narrow]) .floors{flex-direction: column;flex-wrap: nowrap;gap: var(--af-space-6);}.floor{flex: 1 1 auto;min-width: 0;}:host([narrow]) .floor{width: 100%;}.floor-head{display: flex;align-items: baseline;gap: var(--af-space-2);margin: 0 0 var(--af-space-3);padding-bottom: var(--af-space-2);border-bottom: var(--af-border);font: var(--af-type-section);}.count{font: var(--af-type-meta);color: var(--af-text-3);}.rooms{display: grid;grid-template-columns: repeat(auto-fill, minmax(var(--af-popover-max), 1fr));gap: var(--af-space-4) var(--af-space-10);}:host([narrow]) .rooms{grid-template-columns: minmax(0, 1fr);gap: var(--af-space-2);}.room{min-width: 0;}.room-head{display: flex;align-items: center;gap: var(--af-space-2);margin: 0;padding: var(--af-space-2) 0;font: var(--af-type-sub);color: var(--af-text);}.room-mark{flex: none;width: calc(var(--af-space-6) + var(--af-space-1));height: calc(var(--af-space-6) + var(--af-space-1));border-radius: var(--af-radius-sm);box-shadow: var(--af-ring-hairline);object-fit: cover;color: var(--af-text-2);}ha-icon.room-mark{--mdc-icon-size: var(--af-icon-size);display: inline-flex;align-items: center;justify-content: center;box-shadow: none;}.room-fact{margin: 0 0 var(--af-space-1);font: var(--af-type-meta);color: var(--af-text-3);}.items{display: grid;grid-template-columns: minmax(0, 1fr);}.note{display: grid;grid-template-columns: auto minmax(0, 1fr);gap: var(--af-space-1) var(--af-space-3);max-width: var(--af-measure);margin-top: var(--af-space-6);padding-top: var(--af-space-4);border-top: var(--af-border);color: var(--af-text-2);}.note af-icon{grid-row: span 2;margin-top: var(--af-space-0);}.note strong{font: var(--af-type-ui-strong);color: var(--af-text);}.note span{font: var(--af-type-body);text-wrap: pretty;}.col.fill{flex: 1;display: flex;flex-direction: column;}.col.fill af-empty{flex: 1;}.armbar{position: sticky;bottom: calc(var(--af-space-4) + var(--af-safe-bottom));z-index: var(--af-z-selection-bar);display: flex;align-items: center;gap: var(--af-space-3);width: min(var(--af-measure), calc(100% - 2 * var(--af-gutter)));margin: calc(-1 * (var(--af-control-h-lg) + var(--af-space-4) * 2)) auto var(--af-space-4);padding: var(--af-space-2) var(--af-space-2) var(--af-space-2) var(--af-space-3);background: var(--af-surface-raised);border-radius: var(--af-radius-md);box-shadow: var(--af-shadow-float);font: var(--af-type-ui);animation: rise var(--af-dur-base) var(--af-ease-out);}.armbar af-image{flex: none;width: var(--af-thumb-xs);height: var(--af-thumb-sm);border-radius: var(--af-radius-xs);}.armbar span{flex: 1;min-width: 0;text-wrap: pretty;}@keyframes rise{from{opacity: 0;transform: translateY(var(--af-shift-under));}}@media (prefers-reduced-motion: reduce){.armbar{animation: none;}}`]}connectedCallback(){super.connectedCallback(),window.addEventListener("keydown",this.onKey);const e=Ae(this);e&&(this.mainObserver=new ResizeObserver(()=>{const t=parseFloat(getComputedStyle(e).paddingBottom)||0;this.style.setProperty("--_fill",`${Math.max(0,e.clientHeight-t)}px`)}),this.mainObserver.observe(e))}disconnectedCallback(){super.disconnectedCallback(),window.removeEventListener("keydown",this.onKey),this.widthObserver?.disconnect(),this.mainObserver?.disconnect(),this.endDrag()}willUpdate(e){super.willUpdate(e),this.hasUpdated||this.measure(this.getBoundingClientRect().width)}firstUpdated(){this.widthObserver=new ResizeObserver(([e])=>this.measure(e?.contentRect.width??0)),this.widthObserver.observe(this)}updated(e){super.updated(e),this.glide(),this.route?.params[0]||this.loadBattery()}loadBattery(){const e=this.store.value,t=e.state.frames.filter(Y),s=`${new Date().toDateString()}|${t.map(i=>`${i.info.device_id}:${i.status?.battery}`).join(",")}`;s!==this.batteryKey&&(this.batteryKey=s,Promise.all(t.map(async i=>{try{return[i.info.device_id,await e.actions.batteryRuntime(i.info.device_id)]}catch{return null}})).then(i=>{s===this.batteryKey&&(this.batteryAt=Date.now(),this.battery=new Map(i.filter(o=>o!==null)))}))}batteryRows(){const e=this.store.value;return e.state.frames.flatMap(t=>{const s=this.battery.get(t.info.device_id)?.runtime;return s?[{deviceId:t.info.device_id,name:e.frameName(t.info.device_id),gen:t.info.generation,level:t.status?.battery??null,runtime:s}]:[]})}glide(){const e=[...this.renderRoot.querySelectorAll("af-frame-unit")],t=this.getBoundingClientRect(),s=[...new Set(e.map(d=>d.parentElement))],i=e.map(d=>`${d.getAttribute("device-id")}@${s.indexOf(d.parentElement)}`).join(","),o=i!==this.order&&t.width===this.rectsWidth,l=new Map;for(const d of e){const f=d.getAttribute("device-id")??"",p=getComputedStyle(d).transform,u=p.startsWith("matrix")?new DOMMatrixReadOnly(p):{e:0,f:0},m=d.getBoundingClientRect(),v=new DOMRect(m.left-t.left-u.e,m.top-t.top-u.f,m.width,m.height);l.set(f,v);const y=this.rects.get(f);if(!y||!o)continue;const b=y.left-v.left,S=y.top-v.top;Math.abs(b)<1&&Math.abs(S)<1||xe(d,[{transform:We(b,S)},{transform:"none"}],{duration:N.push})}this.rects=l,this.rectsWidth=t.width,this.order=i}measure(e){if(!e)return;const t=e<600;t!==this.narrow&&(this.narrow=t,this.toggleAttribute("narrow",t));const s=e>=1100;s!==this.wide&&(this.wide=s,this.toggleAttribute("wide",s));const i=e>=900;i!==this.side&&(this.side=i,this.toggleAttribute("side",i))}headAction(e,t){if(e.allOffline)return r`<af-button variant="primary" icon="rotate" ?block=${this.narrow} ?loading=${this.reloading} @click=${()=>{this.reload()}}>${a("frames.allOffline.action")}</af-button>`;if(!e.noSchedule||!t)return c;const s=`${this.basePath}/schedules/new`;return r`<af-button variant="secondary" icon="plus" ?block=${this.narrow} href=${s} @click=${i=>ie(i,this,s)}>${a("frames.next.create")}</af-button>`}async searchAgain(){this.searching=true;try{await this.store.value.rescanFrames()}finally{this.searching=false}}async reload(){this.reloading=true;try{await this.store.value.bootstrap()}finally{this.reloading=false}}async send(e,t){const s=this.store.value;try{await s.actions.send({image_ids:[e.id],targets:[t],fit:"cover",temporary_seconds:null})}catch(i){const o=i instanceof Ve&&i.code==="budget_exhausted"?a("term.budgetExhausted"):q(i);s.toast(a("frames.sendFailed",{reason:o}),{tone:"red"})}}endDrag(){this.trayEl?.drag?.cancel()}unitHit(e,t){for(const s of this.renderRoot.querySelectorAll("af-frame-unit")){const i=s.getBoundingClientRect();if(e<i.left||e>i.right||t<i.top||t>i.bottom)continue;const o=s.deviceId,l=this.store.value,d=l.frame(o)?.status?.online===false,f=vt(s);return{id:o,accepts:true,shape:f,land:f,reason:d?a("targets.noteOffline",{name:l.frameName(o)}):void 0}}return null}get sizeClass(){return this.narrow?"narrow":this.wide?"wide":"medium"}renderUnit(e,t){return r`<af-frame-unit
      device-id=${e.info.device_id}
      href="${this.basePath}/frames/${encodeURIComponent(e.info.device_id)}"
      size=${this.sizeClass}
      ?in-room=${t}
      ?target=${!!this.armed||this.dropOn===e.info.device_id}
      ?drop=${this.dropOn===e.info.device_id}
      .runtime=${this.batteryAt?this.battery.get(e.info.device_id)?.runtime??null:void 0}
      .now=${this.batteryAt}
      @af-pick-image=${s=>{this.pickFor=s.detail.deviceId,this.pickOpen=true}}
      @af-unit-choose=${s=>{const i=this.armed;this.armed=null,i&&this.send(i,s.detail.deviceId)}}
    ></af-frame-unit>`}renderItems(e,t){return r`<div class="items">${ee(e,s=>s.info.device_id,s=>this.renderUnit(s,t))}</div>`}roomMark(e){return e.picture?r`<img class="room-mark" src=${e.picture} alt="" loading="lazy" />`:e.icon&&customElements.get("ha-icon")?r`<ha-icon class="room-mark" icon=${e.icon}></ha-icon>`:c}renderRoom(e,t){return r`<section class="room" aria-label=${e.area.name}>
      <h3 class="room-head">${this.roomMark(e.area)}<span>${e.area.name}</span></h3>
      ${t?r`<p class="room-fact">${a("frames.room.noSchedule")}</p>`:c}
      ${this.renderItems(e.frames,true)}
    </section>`}renderSection(e,t,s){const i=e.kind==="floor"?e.floor?.name??"":e.kind==="nofloor"?a("frames.floor.none"):a("frames.room.none"),o=r`<span class="count">${a("count.frames",{n:e.count})}</span>`,l=t?r`<h2 class="floor-head"><span class="floor-name">${i}</span>${o}</h2>`:c;return e.kind==="noroom"?r`<div class="floor" data-kind=${e.kind}>
        ${l}
        <section class="room" aria-label=${a("frames.room.none")}>
          ${t?c:r`<h3 class="room-head">${a("frames.room.none")}</h3>`}
          <p class="room-fact">${a("frames.room.noneFact")}</p>
          ${this.renderItems(e.frames,false)}
        </section>
      </div>`:r`<div class="floor" data-kind=${e.kind}>${l}<div class="rooms">${e.rooms.map(d=>this.renderRoom(d,s))}</div></div>`}renderBoard(e,t,s){return e.hasRooms?r`<div class="floors">${e.sections.map(i=>this.renderSection(i,e.floorHeadings,s))}</div>`:r`<div class="floors"><div class="floor">${this.renderItems(e.flat,false)}</div></div>
        ${t?r`<div class="note">
              <af-icon name="info"></af-icon>
              <strong>${a("frames.note.title")}</strong>
              <span>${a("frames.note.text")} <af-help topic="help.frames.rooms" about=${a("frames.note.title")}></af-help></span>
            </div>`:c}`}renderTray(){return r`<af-frames-tray
      layout=${this.side?"side":"strip"}
      base-path=${this.basePath}
      armed-id=${this.armed?.id??""}
      .dropAt=${(e,t)=>this.unitHit(e,t)}
      .dragHost=${this.renderRoot}
      @tray-arm=${e=>this.armed=e.detail}
      @tray-over=${e=>{e.detail!==this.dropOn&&(this.dropOn=e.detail)}}
      @tray-send=${e=>{this.send(e.detail.image,e.detail.deviceId)}}
    ></af-frames-tray>`}renderList(){const e=this.store.value.state,t=this.store.value.house(),s=this.store.value,i=Date.now(),o=Nt(e.frames,i,f=>je({entry:f,delivery:s.activeDelivery(f.info.device_id),externalAt:e.externalChange[f.info.device_id],nowMs:i}),f=>s.frameName(f.info.device_id)),l=e.frames.filter(f=>!f.info.size_class_set).length;if(e.frames.length===0){const f=e.isAdmin;return r`<div class="page">
        <section class="wall surround">
          <div class="col head">
            <af-page-header heading=${a("nav.frames")}><af-help slot="help" topic="help.frames" about=${a("nav.frames")}></af-help></af-page-header>
          </div>
          <div class="col fill">
            <af-empty
              headline=${a("frames.empty.title")}
              lead=${a("frames.empty.text")}
              text=${a("frames.empty.lead")}
              .causes=${[1,2,3].map(p=>a(`frames.empty.cause${p}`))}
              hint=${f?"":a("frames.empty.nonAdmin")}
            >
              ${f?r`<af-button variant="primary" icon="rotate" ?loading=${this.searching} loading-label=${a("frames.empty.searching")} @click=${()=>{this.searchAgain()}}>${a("frames.empty.action")}</af-button>
                    <af-button variant="quiet" trailing-icon="external" @click=${()=>$(this,"af-navigate",Qe)}>${a("frames.empty.actionOpen")}</af-button>`:c}
              <af-help slot="help" text topic=${f?"help.setup.noFrames":"help.error.noFrames"}></af-help>
            </af-empty>
          </div>
        </section>
      </div>`}const d=this.headAction(o,e.isAdmin);return r`<div class="page ${this.armed?"armed":""}">
      <section class="wall surround">
        <div class="col head">
          <af-page-header heading=${a("nav.frames")} fact=${[o.title,o.fact].filter(Boolean).join(" ")} ?problem=${o.tone!==""}>${this.narrow?c:d}<af-help slot="help" topic=${o.allOffline?"help.frame.offline":"help.frames"} about=${a("nav.frames")}></af-help></af-page-header>
          ${this.narrow&&d!==c?r`<div class="head-action">${d}</div>`:c}
          ${l?r`<p class="assumed">${a(e.isAdmin?"frames.assumed":"frames.assumedViewer",{n:l})}</p>`:c}
        </div>
        <div class="col board ${this.narrow?"":"with-tray"}">
          <div class="house">${this.renderBoard(t,e.isAdmin,o.noSchedule)}</div>
          ${this.narrow?c:this.renderTray()}
          <af-battery-overview .rows=${this.batteryRows()} .now=${this.batteryAt} base-path=${this.basePath}></af-battery-overview>
        </div>
      </section>
      ${this.armed?r`<div class="armbar" role="status">
            <af-image src=${this.armed.thumb_url} avg-color=${this.armed.avg_color} alt="" eager></af-image>
            <span>${this.armed.title?.trim()?a("frames.arm.prompt",{title:this.armed.title.trim()}):a("frames.arm.promptPicture")}</span>
            <af-button variant="quiet" @click=${()=>this.armed=null}>${a("action.cancel")}</af-button>
          </div>`:c}
      <af-frame-picker device-id=${this.pickFor} ?open=${this.pickOpen} @af-close=${()=>this.pickOpen=false}></af-frame-picker>
    </div>`}render(){const e=this.route?.params[0];return e?r`<af-frame-detail device-id=${e} base-path=${this.basePath} .route=${this.route}></af-frame-detail>`:this.renderList()}};h([w({attribute:false})],I.prototype,"route",void 0);h([w()],I.prototype,"basePath",void 0);h([g()],I.prototype,"pickFor",void 0);h([g()],I.prototype,"pickOpen",void 0);h([g()],I.prototype,"reloading",void 0);h([g()],I.prototype,"searching",void 0);h([g()],I.prototype,"narrow",void 0);h([g()],I.prototype,"wide",void 0);h([g()],I.prototype,"side",void 0);h([Q("af-frames-tray")],I.prototype,"trayEl",void 0);h([g()],I.prototype,"armed",void 0);h([g()],I.prototype,"dropOn",void 0);h([g()],I.prototype,"battery",void 0);h([g()],I.prototype,"batteryAt",void 0);I=h([E("af-view-frames")],I);export{I as AfViewFrames};
