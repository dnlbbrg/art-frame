import{b as O,i as k,n as v,r as C,A as F,S as ee,t as a,ac as oe,e as le,Q as u,f as o,j as D,aP as U,H as M,q as P,E as T,aQ as X,v as ce,c as p,a5 as de,al as pe,a as ue,z as he,x as V,aR as Y,a4 as fe,Y as ve,V as me,X as ge,Z as be,o as ye,a0 as we,ad as $e}from"./main-CL3v-DH4.js";import"./logic-DYrzdz6H.js";import{f as xe,t as ke,g as Se,b as _e,O as N,h as L,j as Re}from"./strings-Dy3Imtlh.js";import"./af-page-header-JxHM0i0R.js";import"./af-rolling-number-nJvjAGC4.js";import{o as q}from"./logic-EqK0okfU.js";import{S as A,i as te,h as Ae,a as Ce,l as ae,w as Ee,b as Me,d as Pe,s as Te,f as Oe,K as G,c as Fe}from"./budget-meter-BASLXG8W.js";import{a as De,u as je}from"./describe-DX5ChT_8.js";import{p as ze}from"./forecast-BpDDo9Mo.js";var Ne=Object.defineProperty,Le=Object.getOwnPropertyDescriptor,R=(t,e,r,i)=>{for(var s=i>1?void 0:i?Le(e,r):e,n=t.length-1,l;n>=0;n--)(l=t[n])&&(s=(i?l(e,r,s):l(s))||s);return i&&s&&Ne(e,r,s),s};const re=1e4,I=1e3,B=9500,qe=100,Ue=500,Xe=450,Ie=2e3;function W(t){const e=Number(t);return t.trim()!==""&&Number.isInteger(e)&&e%qe===0&&e>=I&&e<=B?e:null}function K(){return a("set.budget.shareRange",{min:u(I),max:u(B),limit:u(re)})}let $=class extends F{constructor(){super(...arguments),this.share=0,this.admin=false,this.draft=null,this.status="idle",this.message="",this.store=new ee(this),this.timer=0,this.statusTimer=0,this.saving=false}disconnectedCallback(){super.disconnectedCallback(),this.timer&&this.commit(),window.clearTimeout(this.statusTimer)}onInput(t){this.draft=t,window.clearTimeout(this.timer),this.timer=0,W(t)!==null&&(this.status==="error"&&(this.status="idle"),this.timer=window.setTimeout(()=>void this.commit(),Xe))}async commit(){window.clearTimeout(this.timer),this.timer=0;const t=this.draft;if(t===null||this.saving)return;const e=W(t);if(e===null){this.show("error",K());return}if(e===this.share){this.draft=null;return}this.saving=true;try{await this.store.value.actions.setShare(e),this.draft===t&&(this.draft=null),this.show("saved",a("set.budget.shareSaved"))}catch(r){this.show("error",r instanceof oe&&r.code==="invalid_format"?K():a("set.budget.shareFailed",{reason:le(r)}))}finally{this.saving=false}}show(t,e){this.status=t,this.message=e,window.clearTimeout(this.statusTimer),t==="saved"&&(this.statusTimer=window.setTimeout(()=>this.status="idle",Ie))}render(){const t=o`<p>${a("set.budget.account",{share:u(this.share),limit:u(re)})}</p>`;return this.admin?o`${t}
      <af-field
        variant="value"
        type="number"
        stepper
        chars="5"
        label=${a("set.budget.shareLabel")}
        unit=${a("set.budget.shareUnit")}
        .min=${I}
        .max=${B}
        .step=${Ue}
        .value=${this.draft??String(this.share)}
        ?error=${this.status==="error"}
        @af-input=${e=>this.onInput(e.detail)}
        @af-commit=${()=>void this.commit()}
        @focusout=${()=>void this.commit()}
      ></af-field>
      <p class="line ${this.status}" role="status" aria-live="polite">${this.status==="idle"?a("set.budget.shareElsewhere"):this.message}</p>`:t}};$.styles=[O,k`:host{display: flex;flex-direction: column;align-items: flex-start;gap: var(--af-space-3);}p{margin: 0;font: var(--af-type-meta);color: var(--af-text-2);text-wrap: pretty;}.line{margin-top: calc(-1 * var(--af-space-2));color: var(--af-text-3);}.line.saved{color: var(--af-success-text);}.line.error{color: var(--af-danger-text);}`];R([v({type:Number})],$.prototype,"share",2);R([v({type:Boolean})],$.prototype,"admin",2);R([C()],$.prototype,"draft",2);R([C()],$.prototype,"status",2);R([C()],$.prototype,"message",2);$=R([D("af-budget-share")],$);const se=k`:host{--kind: var(--af-chart-status);}:host([kind="confirm"]){--kind: var(--af-chart-confirm);}:host([kind="command"]){--kind: var(--af-chart-command);}`,H=k`.readout{margin: 0 0 var(--af-space-2);min-height: 1lh;font: var(--af-type-meta);color: var(--af-text-2);font-variant-numeric: tabular-nums;text-wrap: pretty;}.readout.on{color: var(--af-text);}@container (width < 480px){.readout{min-height: 2lh;}}[role="slider"]{touch-action: pan-y;cursor: crosshair;}`,Be=[O,se,H,k`:host{display: block;--curve-h: var(--af-chart-h);}.wrap{container-type: inline-size;}.plot{position: relative;height: var(--curve-h);margin-top: var(--af-space-5);border-bottom: var(--af-border);}@container (width < 480px){.plot{height: calc(var(--af-chart-h) - var(--af-space-8));}}.scale{position: absolute;left: 0;right: 0;top: 0;border-top: var(--af-line-w) dashed var(--af-line-strong);}.scale.mid{top: 50%;border-top-style: dotted;border-top-color: var(--af-line);}.scale span.off{visibility: hidden;}.scale span{position: absolute;right: 0;bottom: var(--af-space-0);font: var(--af-type-tick);color: var(--af-text-3);background: var(--af-surface-raised);padding-left: var(--af-space-1);font-variant-numeric: tabular-nums;}.cols{position: absolute;inset: 0;display: grid;grid-template-columns: repeat(24, 1fr);gap: var(--af-space-0);align-items: end;}.col{position: relative;height: 100%;display: flex;align-items: flex-end;}.col i{display: block;width: 100%;min-height: var(--af-line-w);background: var(--kind);transform-origin: bottom;transition: opacity var(--af-dur-fast) var(--af-ease-std);}.col.now i{box-shadow: inset 0 var(--af-rule-w) var(--af-text);}.col.later i{min-height: 0;height: var(--af-line-w);background: var(--af-line-strong);}.wait .col i{transform: scaleY(0);}.reading .col:not(.on) i{opacity: var(--af-chart-dim);}.cross{position: absolute;top: 0;bottom: 0;width: 0;border-left: var(--af-line-w) solid var(--af-text-2);pointer-events: none;}.flag{position: absolute;transform: translate(-50%, calc(-1 * var(--af-space-1)));padding: 0 var(--af-space-1);border-radius: var(--af-radius-xs);background: var(--af-surface-inverse);color: var(--af-text-on-inverse);font: var(--af-type-caption);font-weight: var(--af-weight-strong);font-variant-numeric: tabular-nums;white-space: nowrap;pointer-events: none;translate: 0 -100%;}.flag.start{transform: translate(0, calc(-1 * var(--af-space-1)));}.flag.end{transform: translate(-100%, calc(-1 * var(--af-space-1)));}.nowclip{position: absolute;inset: 0;overflow: hidden;pointer-events: none;}.nowline{position: absolute;inset: 0;pointer-events: none;transition: transform var(--af-dur-slow) var(--af-ease-out);}.nowline::before{content: "";position: absolute;top: 0;bottom: 0;left: 0;border-left: var(--af-line-w) dashed var(--af-text);}.axis{position: relative;height: var(--af-space-4);font: var(--af-type-tick);color: var(--af-text-3);font-variant-numeric: tabular-nums;}.axis span{position: absolute;top: var(--af-space-0);transform: translateX(-50%);}.axis span:first-child{transform: none;}.axis span:last-child{transform: translateX(-100%);}@media (prefers-reduced-motion: reduce){.wait .col i{transform: none;}.col i, .nowline{transition: none;}}`],He=[O,se,H,k`:host{display: block;}.wrap{container-type: inline-size;}.days{display: grid;grid-auto-flow: column;grid-auto-columns: minmax(0, 1fr);gap: var(--af-space-2);}.d{display: flex;flex-direction: column;gap: var(--af-space-1);min-width: 0;font: var(--af-type-meta);color: var(--af-text-2);font-variant-numeric: tabular-nums;transition: opacity var(--af-dur-fast) var(--af-ease-std);}.d.today{color: var(--af-text);font-weight: var(--af-weight-strong);}.reading .d:not(.on){opacity: var(--af-chart-dim);}.d.on{color: var(--af-text);}.bar{height: var(--af-mark);background: var(--af-line);overflow: hidden;}.bar i{display: block;height: 100%;background: var(--kind);transform-origin: left;transition: transform var(--af-dur-slow) var(--af-ease-out);}.wait .bar i{transform: scaleX(0) !important;transition: none;}.today .bar i{background: var(--af-text);}.d.tight .bar i{background: var(--af-warning);}.d.over .bar i{background: var(--af-danger);}.n{white-space: nowrap;font: var(--af-type-tick);}.today .n{color: var(--af-text);}.d.tight .n{color: var(--af-warning-text);}.d.over .n{color: var(--af-danger-text);}@media (prefers-reduced-motion: reduce){.bar i, .d{transition: none;}.wait .bar i{transform: none;}}`];var Ve=Object.defineProperty,Ye=Object.getOwnPropertyDescriptor,b=(t,e,r,i)=>{for(var s=i>1?void 0:i?Ye(e,r):e,n=t.length-1,l;n>=0;n--)(l=t[n])&&(s=(i?l(e,r,s):l(s))||s);return i&&s&&Ve(e,r,s),s};function Q(t){const e=Math.max(0,...t);if(e<=0)return 0;const r=10**Math.floor(Math.log10(e));return([1,2,2.5,5,10].find(s=>s*r>=e)??10)*r}const E=24,Ge=2;function We(t,e){if(t<=0)return 0;const r=(e+Ge)/E;return r<=0?E:Math.min(E,Math.ceil(t/r))}function Ke(t,e,r,i){if(r<=0)return false;const s=E-i;return!t.some((n,l)=>l>=s&&l<=e&&n/r>=.5)}let w=class extends F{constructor(){super(...arguments),this.hourly=[],this.kind="status",this.share=5e3,this.hour=0,this.minute=0,this.midCovered=3,this.scrub=new A(this,()=>this.hourly.length===24?24:0,()=>this.hour),this.sight=new U(this,()=>this.hourly.length===24,()=>this.renderRoot.querySelector(".plot"),()=>this.enter()),this.drawn=[],this.resize=new ResizeObserver(()=>this.measureMid())}connectedCallback(){super.connectedCallback(),this.hasUpdated&&this.updateComplete.then(()=>this.observe())}disconnectedCallback(){super.disconnectedCallback(),this.resize.disconnect()}enter(){this.renderRoot.querySelectorAll(".col:not(.later) i").forEach((t,e)=>{M(t,[{transform:"scaleY(0)"},{transform:"none"}],{duration:P.slow,easing:T.out,delay:e*X.chart,fill:"backwards"})})}updated(t){this.observe();const e=this.heights();this.sight.entered&&!ce()&&(t.has("hourly")||t.has("hour"))&&this.drawn.length===24&&this.renderRoot.querySelectorAll(".col i").forEach((r,i)=>{const s=this.drawn[i]??0,n=e[i]??0;n<=0||Math.abs(s-n)<.001||M(r,[{transform:`scaleY(${s/n})`},{transform:"none"}],{duration:P.slow,easing:T.out})}),this.drawn=e}heights(){if(this.hourly.length!==24)return[];const t=Q(this.hourly.slice(0,this.hour+1));return this.hourly.map((e,r)=>r<=this.hour&&t>0?e/t:0)}observe(){for(const t of this.renderRoot.querySelectorAll(".plot, .scale.mid span"))this.resize.observe(t)}measureMid(){const t=this.renderRoot.querySelector(".plot"),e=this.renderRoot.querySelector(".scale.mid span"),r=t?.getBoundingClientRect().width??0;if(!e||r<=0)return;const i=We(e.getBoundingClientRect().width,r);i!==this.midCovered&&(this.midCovered=i)}at(t){const e=t.currentTarget.getBoundingClientRect();return te(t.clientX-e.left,e.width,24)}render(){if(this.hourly.length!==24)return p;const t=this.hourly.slice(0,this.hour+1),e=Q(t),r=t.reduce((d,h)=>d+h,0),i=this.scrub.active,s=i===null?null:Ae(this.hourly,i,this.hour),n=Ce(this.hourly,i,this.hour,this.share),l=d=>(d+.5)/24*100,c=d=>e>0?d/e*100:0;return o`<div class="wrap">
      <p class="readout ${i===null?"":"on"}" aria-live="polite">${n}</p>
      <div
        class="plot"
        role="slider"
        tabindex="0"
        aria-label=${a("set.curve.aria",{used:u(r),share:u(this.share)})}
        aria-valuemin="0"
        aria-valuemax="23"
        aria-valuenow=${i??this.hour}
        aria-valuetext=${n||a("set.curve.aria",{used:u(r),share:u(this.share)})}
        @pointermove=${d=>this.scrub.pointer(d,this.at(d))}
        @pointerdown=${d=>this.scrub.pointer(d,this.at(d))}
        @pointerleave=${d=>this.scrub.leave(d)}
        @keydown=${d=>this.scrub.key(d)}
        @focus=${d=>this.scrub.focus(d)}
        @blur=${()=>this.scrub.blur()}
      >
        ${r>0?o`<div class="scale"><span>${a("set.curve.scale",{n:u(e)})}</span></div>
              <div class="scale mid"><span class=${Ke(this.hourly,this.hour,e,this.midCovered)?"":"off"}>${u(e/2)}</span></div>`:p}
        <div class="cols ${i===null?"":"reading"} ${this.sight.waiting?"wait":""}">
          ${this.hourly.map((d,h)=>o`<div class="col ${h===this.hour?"now":h>this.hour?"later":""} ${h===i?"on":""}">
                ${r===0?p:h<=this.hour?o`<i style="height:${c(d)}%"></i>`:o`<i></i>`}
              </div>`)}
        </div>
        <div class="nowclip" aria-hidden="true"><div class="nowline" style="transform:translateX(${(this.hour+Math.min(59,Math.max(0,this.minute))/60)/24*100}%)"></div></div>
        ${s?o`<div class="cross" aria-hidden="true" style="left:${l(s.hour)}%"></div>
              ${s.state==="later"?p:o`<span class="flag ${s.hour<2?"start":s.hour>21?"end":""}" aria-hidden="true" style="left:${l(s.hour)}%;top:${100-Math.min(100,c(s.calls))}%"
                    >${u(s.calls)}</span
                  >`}`:p}
      </div>
      <div class="axis" aria-hidden="true">${[0,6,12,18,24].map(d=>o`<span style="left:${d/24*100}%">${String(d).padStart(2,"0")}</span>`)}</div>
    </div>`}};w.styles=Be;b([v({attribute:false})],w.prototype,"hourly",2);b([v({reflect:true})],w.prototype,"kind",2);b([v({type:Number})],w.prototype,"share",2);b([v({type:Number})],w.prototype,"hour",2);b([v({type:Number})],w.prototype,"minute",2);b([C()],w.prototype,"midCovered",2);w=b([D("af-day-curve")],w);let S=class extends F{constructor(){super(...arguments),this.history=[],this.kind="status",this.today="",this.scrub=new A(this,()=>this.history.length,()=>this.history.length-1),this.sight=new U(this,()=>this.history.length>0,()=>this.renderRoot.querySelector(".days"),()=>this.enter())}enter(){this.renderRoot.querySelectorAll(".bar i").forEach((t,e)=>{M(t,[{transform:"scaleX(0)"},{transform:t.style.transform||"none"}],{duration:P.slow,easing:T.out,delay:e*X.list,fill:"backwards"})})}at(t){const e=t.currentTarget.getBoundingClientRect();return te(t.clientX-e.left,e.width,this.history.length)}render(){if(this.history.length===0)return p;const t=new Intl.DateTimeFormat(de(),{weekday:"short"}),e=this.today||ae(new Date),r=this.scrub.active,i=Ee(this.history,r);return o`<div class="wrap">
      <p class="readout ${r===null?"":"on"}" aria-live="polite">${i}</p>
      <div
        class="days ${r===null?"":"reading"} ${this.sight.waiting?"wait":""}"
        role="slider"
        tabindex="0"
        aria-label=${a("set.week.title")}
        aria-valuemin="0"
        aria-valuemax=${this.history.length-1}
        aria-valuenow=${r??this.history.length-1}
        aria-valuetext=${i}
        @pointermove=${s=>this.scrub.pointer(s,this.at(s))}
        @pointerdown=${s=>this.scrub.pointer(s,this.at(s))}
        @pointerleave=${s=>this.scrub.leave(s)}
        @keydown=${s=>this.scrub.key(s)}
        @focus=${s=>this.scrub.focus(s)}
        @blur=${()=>this.scrub.blur()}
      >
        ${this.history.map((s,n)=>{const l=s.share>0?s.used/s.share:0,c=l>=1?"over":l>=.85?"tight":"",d=t.format(new Date(`${s.day}T12:00:00`)).replace(".","");return o`<div class="d ${s.day===e?"today":""} ${c} ${n===r?"on":""}">
            <span>${d}</span>
            <span class="bar"><i style="transform:scaleX(${Math.min(1,l)})"></i></span>
            <span class="n">${u(s.used)}</span>
          </div>`})}
      </div>
    </div>`}};S.styles=He;b([v({attribute:false})],S.prototype,"history",2);b([v({reflect:true})],S.prototype,"kind",2);b([v()],S.prototype,"today",2);S=b([D("af-week-strip")],S);const Qe=[O,pe,H,k`:host{display: block;}.col{container-type: inline-size;}.grid{display: grid;grid-template-columns: minmax(0, 1fr);row-gap: var(--af-space-12);}@container (width >= 1000px){.grid{grid-template-columns: minmax(0, 2fr) minmax(var(--af-ticket-w), 1fr);column-gap: var(--af-space-12);align-items: start;}}.main, .side{display: flex;flex-direction: column;gap: var(--af-space-12);min-width: 0;}:host([narrow]) af-page-header{margin-bottom: 0;}:host([narrow]) .grid, :host([narrow]) .main, :host([narrow]) .side{row-gap: var(--af-space-8);}.main{gap: var(--af-space-6);}section{min-width: 0;}h2{margin: 0 0 var(--af-info-head-gap);font: var(--af-type-section);}.group{background: var(--af-surface-raised);border: var(--af-border);border-radius: var(--af-radius-md);}:host([narrow]) .group, :host([narrow]) .instrument{border-left: 0;border-right: 0;border-radius: 0;margin: 0 calc(-1 * var(--af-gutter));background: transparent;}:host([narrow]) .main > section:first-child .group{margin-top: calc(-1 * var(--af-page-top));border-top: 0;}.rowx{display: flex;align-items: center;justify-content: space-between;gap: var(--af-space-4);min-height: var(--af-row-h);padding: var(--af-space-2) var(--af-space-4);border-bottom: var(--af-border);text-decoration: none;color: inherit;font: var(--af-type-ui);transition: var(--af-state-transition);}.rowx:last-child{border-bottom: 0;}.rowx .l{display: flex;align-items: center;gap: var(--af-space-3);min-width: 0;}.fact{display: flex;justify-content: space-between;gap: var(--af-space-4);padding: var(--af-space-2) 0;font: var(--af-type-ui);}.rowx .r, .fact .r{flex: none;color: var(--af-text-2);font: var(--af-type-meta);text-align: right;}.rowx .r.warn, .fact .r.warn{color: var(--af-warning-text);}.rowx small{display: block;font: var(--af-type-meta);color: var(--af-text-2);}.rowx b{font: var(--af-type-ui);display: block;white-space: nowrap;overflow: hidden;text-overflow: ellipsis;}.instrument{container-type: inline-size;padding: var(--af-space-6);background: var(--af-surface-raised);border: var(--af-border);border-radius: var(--af-radius-md);}:host([narrow]) .instrument{padding: var(--af-space-4);}.hero{display: flex;flex-wrap: nowrap;align-items: baseline;justify-content: space-between;gap: var(--af-space-4);margin-bottom: var(--af-space-3);}.big{display: flex;align-items: baseline;gap: var(--af-space-2);min-width: 0;font: var(--af-type-title);}.big af-rolling-number[level="tight"]{--af-roll-color: var(--af-warning-text);}.big af-rolling-number[level="over"]{--af-roll-color: var(--af-danger-text);}.big span{font-weight: var(--af-weight-regular);}.countdown{flex: none;font: var(--af-type-meta);color: var(--af-text-2);font-variant-numeric: tabular-nums;text-align: right;white-space: nowrap;}.countdown b{white-space: nowrap;color: var(--af-text);font-weight: var(--af-weight-strong);}@container (width < 600px){.hero{flex-direction: column;gap: var(--af-space-1);}.big{flex-wrap: wrap;column-gap: var(--af-space-2);}.countdown{text-align: left;white-space: normal;}}.calm{margin: 0 0 var(--af-space-2);font: var(--af-type-meta);color: var(--af-text-2);}.apart-calls{margin-top: var(--af-space-2);}.register{display: grid;grid-template-columns: minmax(0, 1fr);column-gap: var(--af-space-8);margin: var(--af-space-4) 0 0;padding: 0;list-style: none;}@container (width >= 600px){.register{grid-template-columns: repeat(2, minmax(0, 1fr));}}.register li{display: grid;grid-template-columns: var(--af-mark) minmax(0, 1fr) auto;align-items: baseline;gap: var(--af-space-2);padding: var(--af-space-2) 0;border-top: var(--af-border);font: var(--af-type-ui);}.register li .swatch{align-self: start;margin-top: calc((1lh - var(--af-mark)) / 2);}.register li .swatch.reserve{background: var(--af-chart-reserve);box-shadow: inset var(--af-rule-w) 0 var(--af-chart-command), inset 0 0 0 var(--af-line-w) var(--af-chart-command);}.register li .swatch.own{visibility: hidden;}.register li .lab{display: flex;flex-direction: column;min-width: 0;}.register li .lab > span{display: flex;align-items: center;}.register li .lab af-help{margin-inline-start: var(--af-space-1);}.register li small{min-width: 0;font: var(--af-type-meta);color: var(--af-text-3);text-wrap: pretty;}.register li b{font-weight: var(--af-weight-strong);font-variant-numeric: tabular-nums;text-align: right;}`],Ze=[k`.register li{transition: opacity var(--af-dur-fast) var(--af-ease-std);}.register.reading li:not(.on){opacity: var(--af-chart-dim);}.register li.apart{color: var(--af-text-2);}.block{margin-top: var(--af-space-6);padding-top: var(--af-space-4);border-top: var(--af-border);}.block h3{margin: 0 0 var(--af-space-3);font: var(--af-type-sub);}.takt p{margin: 0 0 var(--af-space-2);font: var(--af-type-ui);}.tiers{display: flex;flex-wrap: wrap;gap: var(--af-space-1) var(--af-space-4);font: var(--af-type-meta);color: var(--af-text-3);}.tiers .on{color: var(--af-text);font-weight: var(--af-weight-strong);}.pf{display: grid;grid-template-columns: var(--af-icon-lg) minmax(0, var(--af-frame-mini)) minmax(0, 1fr) var(--af-thumb-md);align-items: center;gap: var(--af-space-3);min-height: var(--af-thumb-xs);font: var(--af-type-ui);}.pf .name{white-space: nowrap;overflow: hidden;text-overflow: ellipsis;}.pf .bar{height: var(--af-space-1);background: var(--af-line);overflow: hidden;}.pf .bar i{display: block;height: 100%;background: var(--kind);transform-origin: left center;transition: transform var(--af-dur-slow) var(--af-ease-out);}.pf .n{text-align: right;font: var(--af-type-meta);color: var(--af-text-2);font-variant-numeric: tabular-nums;}.pfs .pf{transition: opacity var(--af-dur-fast) var(--af-ease-std);}.pfs.reading .pf:not(.on){opacity: var(--af-chart-dim);}.pfs.wait .bar i{transform: scaleX(0) !important;transition: none;}.store{padding: var(--af-space-4);border-bottom: var(--af-border);}.store-head{display: flex;align-items: baseline;gap: var(--af-space-2);margin-bottom: var(--af-space-3);}.store-head b{font: var(--af-type-figure);font-variant-numeric: tabular-nums;letter-spacing: var(--af-track-figure);}.store-head span{font: var(--af-type-meta);color: var(--af-text-2);}.store-backup{margin: var(--af-space-3) 0 0;font: var(--af-type-meta);color: var(--af-text-2);}.group > .store-backup{margin: 0;padding: var(--af-space-3) var(--af-space-4) var(--af-space-4);}.free{display: inline-flex;align-items: center;gap: var(--af-space-2);font-variant-numeric: tabular-nums;}.swatch.low{--swatch: var(--af-warning);}.store-legend{display: grid;margin: 0;padding: 0;list-style: none;font: var(--af-type-ui);color: var(--af-text-2);}.store-legend li{display: flex;align-items: baseline;justify-content: space-between;gap: var(--af-space-4);padding: var(--af-space-1) 0;}.store-legend b{color: var(--af-text);font-weight: var(--af-weight-strong);font-variant-numeric: tabular-nums;}.store-legend li{transition: opacity var(--af-dur-fast) var(--af-ease-std);}.store-legend.reading li:not(.on){opacity: var(--af-chart-dim);}.meter-read{margin: var(--af-space-3) 0 0;}.store .readout{margin: var(--af-space-2) 0 0;}.seen{font: var(--af-type-meta);color: var(--af-text-2);white-space: nowrap;font-variant-numeric: tabular-nums;}:host([narrow]) .seen{display: none;}.rowx.pathrow{flex-wrap: wrap;row-gap: 0;}.path{display: flex;align-items: center;gap: var(--af-space-2);min-width: 0;margin-left: auto;}.path > af-icon-button:last-child{margin-inline-end: calc((var(--af-icon-size) - var(--af-control-h-sm)) / 2);}.path code{min-width: 0;font: var(--af-type-meta);color: var(--af-text-2);overflow-wrap: anywhere;}af-menu{display: block;}.group > af-list-item + af-list-item{border-top: var(--af-border);}.mini{display: grid;place-items: center start;width: var(--af-thumb-sm);}.version{margin: calc(-1 * var(--af-space-2)) 0 var(--af-space-3);font: var(--af-type-meta);color: var(--af-text-2);font-variant-numeric: tabular-nums;}.links{margin: 0;padding: 0;list-style: none;}.links a, .links af-list-item{margin: 0 calc(-1 * var(--af-space-4));}.links a{display: flex;align-items: center;gap: var(--af-space-3);min-height: var(--af-row-h);padding: var(--af-row-pad-y) var(--af-space-4);color: var(--af-text);font: var(--af-type-ui);text-decoration: none;transition: var(--af-state-transition);}@media (hover: hover){.links a:hover{background: var(--af-layer-hover);}}.links a:active{background: var(--af-layer-pressed);}.links a af-icon{color: var(--af-text-2);}.links a span{flex: 1;}.links .muted{min-height: var(--af-target-min);display: flex;align-items: center;font: var(--af-type-meta);color: var(--af-text-2);}@media (prefers-reduced-motion: reduce){.pf .bar i, .pfs .pf, .register li, .store-legend li{transition: none;}.pfs.wait .bar i{transform: none;}}`];var Je=Object.defineProperty,et=Object.getOwnPropertyDescriptor,j=(t,e,r,i)=>{for(var s=i>1?void 0:i?et(e,r):e,n=t.length-1,l;n>=0;n--)(l=t[n])&&(s=(i?l(e,r,s):l(s))||s);return i&&s&&Je(e,r,s),s};const tt=5e9,Z=[{id:"active",minutes:5},{id:"calm",minutes:15},{id:"tight",minutes:30}];function J(t){const e=q(t.info,"online_status")?t.status?.online:null,r=q(t.info,"battery")?t.status?.battery:null;return[t.info.generation?a("set.frames.gen",{n:t.info.generation}):"",e===true?a("frame.online"):e===false?a("frame.offline"):"",typeof r=="number"&&e!==false?a("frame.battery",{percent:we(r)}):""].filter(Boolean).join(", ")}const at=24,rt=40;let _=class extends F{constructor(){super(...arguments),this.basePath="",this.store=new ee(this),this.size=new ue(this),this.tick=Date.now(),this.timer=0,this.activity=new he(this,{activate:()=>{this.tick=this.clock(),this.timer=window.setInterval(()=>this.tick=this.clock(),3e4)},deactivate:()=>window.clearInterval(this.timer)}),this.pfScrub=new A(this,()=>this.perFrame().rows.length,()=>0,()=>[this.renderRoot.querySelector(".pfs")]),this.storeScrub=new A(this,()=>this.storageParts().length,()=>0,()=>[this.renderRoot.querySelector(".store-scrub")]),this.regScrub=new A(this,()=>this.registerParts().length,()=>0,()=>[this.renderRoot.querySelector("af-budget-meter"),this.renderRoot.querySelector(".register")]),this.pfSight=new U(this,()=>this.store.value.state.status==="ready"&&this.perFrame().rows.length>0,()=>this.renderRoot.querySelector(".pfs"),()=>this.renderRoot.querySelectorAll(".pfs .bar i").forEach((t,e)=>{M(t,[{transform:"scaleX(0)"},{transform:t.style.transform||"none"}],{duration:P.slow,easing:T.out,delay:e*X.list,fill:"backwards"})}))}clock(){try{return this.store.value.now()}catch{return Date.now()}}lastAnswer(){const t=this.store.value.state.frames.flatMap(e=>e.status?[Date.parse(e.status.observed_at)]:[]);return t.length?Math.max(...t):null}renderConnection(){const t=this.store.value.state,e=!t.connected,r=t.isAdmin&&t.appConnection==="needs_login",i=!e&&!r,s=e?a("set.conn.lostShort"):r?a("set.conn.appFailed"):a("set.conn.ok"),n=this.lastAnswer();return o`<section aria-label=${a("set.conn.title")}>
      ${e?o`<af-empty tier="section" headline=${n?a("set.conn.lost.text",{time:V(n)}):a("set.conn.lost.noTime")}></af-empty>`:p}
      <div class="group">
        <af-list-item expandable>
          <span slot="leading" class="swatch" style="--swatch:var(${i?"--af-success":"--af-warning"})"></span>
          <b>${s}</b>
          <span slot="trailing">${a("action.details")}</span>
          <div slot="detail">
            <div class="fact">
              <span>${a("set.conn.cloud")}</span>
              <span class="r">${e?a("set.conn.lostShort"):n?a("set.conn.lastAnswer",{age:Y(Math.max(0,this.tick-n))}):a("set.conn.connected")}${e?o` <af-help topic="help.error.cannotConnect" about=${a("set.conn.cloud")}></af-help>`:p}</span>
            </div>
            ${this.renderReachable()}
            <div class="fact">
              <span>${a("set.conn.app")}</span>
              <span class="r ${r?"warn":""}">${r?o`${a("set.conn.signedOut")} <a href=${fe}>${a("banner.appAuthAction")}</a>`:a("set.conn.connected")}
                <af-help topic=${r?"help.error.appLoginExpired":t.isAdmin?"help.options.app":"help.setup.appAccount"} about=${a("set.conn.app")}></af-help
              ></span>
            </div>
          </div>
        </af-list-item>
      </div>
    </section>`}renderReachable(){const t=this.store.value.state.frames.filter(r=>q(r.info,"online_status")&&typeof r.status?.online=="boolean");if(!t.length)return p;const e=t.filter(r=>r.status?.online===true).length;return o`<div class="fact">
      <span>${a("set.conn.frames")}</span>
      <span class="r ${e<t.length?"warn":""}">${a("set.conn.framesOf",{n:u(e),total:u(t.length)})}</span>
    </div>`}perFrame(){const{usage:t,rotations:e,places:r,frames:i}=this.store.value.state;if(t.by_device){const l=t.by_device,c=i.map(d=>({f:d,calls:l[d.info.device_id]??0}));return{rows:c,total:Math.max(1,c.reduce((d,h)=>d+h.calls,0)),counted:true}}const s=e.filter(xe).map(l=>({r:l,ids:ke(l,r,e)})),n=i.map(l=>({f:l,calls:s.reduce((c,{r:d,ids:h})=>h.includes(l.info.device_id)?c+Se(d,1):c,0)}));return{rows:n,total:Math.max(1,n.reduce((l,c)=>l+c.calls,0)),counted:false}}registerParts(){const{usage:t}=this.store.value.state;return[...t.by_kind?["used","confirm","command"]:["used"],"reserve",...t.app_calls!==void 0?[null]:[]]}onMeterRead(t){const e=t.detail===null?-1:this.registerParts().indexOf(t.detail);this.regScrub.set(e<0?null:e)}budgetReadout(t){const e=this.regScrub.active;if(e===null)return Me(t.used_today,t.share,t.reserve);const r=this.registerParts()[e],i=t.by_kind;if(r===void 0)return"";if(r===null)return a("set.read.app",{label:a("set.reg.appLabel"),n:u(t.app_calls??0),hint:a("set.reg.app")});const s={used:[i?"budget.seg.used":"set.budget.used",i?i.status:t.used_today,"set.reg.status"],confirm:["budget.seg.confirm",i?.confirm??0,"set.reg.confirm"],command:["budget.seg.command",i?.command??0,"set.reg.command"],reserve:["set.budget.reserve",t.reserve,"set.reg.reserve"]},[n,l,c]=s[r]??["",0,""];return a("set.reg.tip",{label:a(n),n:u(l),hint:a(c)})}renderRegister(t){const e=t.by_kind,r=this.regScrub.active;let i=0;const s=(l,c,d,h,f="",x)=>{const y=i++;return o`<li
        class="${f} ${y===r?"on":""}"
        @pointerenter=${m=>this.regScrub.pointer(m,y)}
        @pointerdown=${m=>this.regScrub.pointer(m,y)}
        @pointerleave=${m=>this.regScrub.leave(m)}
      >
        ${l}<span class="lab"><span>${c}${x?o`<af-help topic=${x} about=${c}></af-help>`:p}</span>${d?o`<small>${d}</small>`:p}</span><b>${u(h)}</b>
      </li>`},n=l=>o`<span class="swatch ${l}" style="--swatch:var(${G[l]})"></span>`;return o`<ul class="register ${r===null?"":"reading"}" aria-label=${a("set.budget.legend")}>
      ${e?o`${s(n("status"),a("budget.seg.used"),a("set.reg.status"),e.status,"","help.budget.counts")}${s(n("confirm"),a("budget.seg.confirm"),a("set.reg.confirm"),e.confirm)}${s(n("command"),a("budget.seg.command"),a("set.reg.command"),e.command)}`:s(n("status"),a("set.budget.used"),"",t.used_today,"","help.budget.counts")}
      ${s(o`<span class="swatch reserve"></span>`,a("set.budget.reserve"),a("set.reg.reserveRow"),t.reserve,"apart","help.budget.share")}
      ${t.app_calls!==void 0?s(o`<span class="swatch own"></span>`,a("set.reg.appLabel"),a("set.reg.app"),t.app_calls,"apart"):p}
    </ul>`}renderBudget(){const t=this.store.value,{usage:e,isAdmin:r}=t.state;if(e.share<=0)return o`<section class="budget">
        <h2>${a("set.budget.title")}</h2>
        <af-inline-error headline=${a("set.budget.unavailable")} message=${a("set.budget.unavailable.text")} @af-retry=${()=>void t.retry()}></af-inline-error>
      </section>`;const i=new Date(this.tick),s=t.usageFraction(),n=t.budgetExhausted(),l=n||_e(e.used_today,e.share)==="over"?"over":s>=.85?"tight":"ok",c=ze(e.used_today,e.share,e.projected,i),d=c?c.over&&c.runOut?a("set.budget.runOut",{time:V(c.runOut)}):c.over?a("set.budget.overShare",{n:u(c.value)}):a("set.budget.projected",{n:u(c.value)}):"",h=n?null:Re(s),{rows:f,total:x,counted:y}=this.perFrame(),m=f.reduce((g,ne)=>g+ne.calls,0),ie=De(i),z=Pe(e.by_kind);return o`<section class="budget">
      <h2>${a("set.budget.title")} <af-help topic="help.budget" about=${a("term.budget")}></af-help></h2>
      ${n?o`<af-empty tier="section" headline=${a("sched.exhausted.text",{left:je(i)})}>
            ${r?o`<af-button variant="quiet" icon="external" href=${N}>${a("sched.exhausted.action")}</af-button>`:p}
            <af-help slot="help" text topic="help.repair.budgetExhausted" about=${a("term.budgetExhausted")}></af-help>
          </af-empty>`:p}
      <div class="instrument">
        <div class="hero">
          <div class="big">
            <af-rolling-number count-in .value=${e.used_today} level=${l}></af-rolling-number>
            <span>${a("set.budget.of",{share:u(e.share),pct:Te(e.used_today,e.share)})}</span>
          </div>
          ${n?p:o`<div class="countdown">${a("set.budget.newDayLead")} <b>${ie}</b></div>`}
        </div>
        ${e.used_today===0?o`<p class="calm">${a("set.budget.none")}</p>`:p}
        <af-budget-meter
          scale
          .used=${e.used_today}
          .share=${e.share}
          .reserve=${e.reserve}
          .projected=${c?c.at:null}
          projection-label=${d}
          ?projection-over=${c?.over??false}
          .kinds=${e.by_kind??null}
          level=${l}
          .highlight=${this.regScrub.active===null?null:this.registerParts()[this.regScrub.active]??null}
          @af-read=${g=>this.onMeterRead(g)}
          @pointerdown=${g=>this.regScrub.pointer(g,null)}
          readout
        ></af-budget-meter>
        <p class="readout meter-read ${this.regScrub.active===null?"":"on"}" aria-live="polite">${this.budgetReadout(e)}</p>
        ${this.renderRegister(e)}
        ${e.hourly?.length===24?o`<div class="block">
              <h3>${a("set.curve.title")}</h3>
              <af-day-curve kind=${z} .hourly=${e.hourly} .share=${e.share} .hour=${i.getHours()} .minute=${i.getMinutes()}></af-day-curve>
            </div>`:p}
        ${e.history?.length?o`<div class="block">
              <h3>${a("set.week.title")}</h3>
              <af-week-strip kind=${z} .history=${e.history} .today=${ae(i)}></af-week-strip>
            </div>`:p}
        ${f.length?this.renderPerFrame(f,x,y,m,z):p}
        <div class="takt block">
          <p>${a(n?"set.takt.now.exhausted":`set.takt.now.${h}`,{n:Z.find(g=>g.id===h)?.minutes??0})} <af-help topic="help.budget.polling"></af-help></p>
          <div class="tiers">${Z.map(g=>o`<span class=${g.id===h?"on":""}>${a(`set.takt.tier.${g.id}`,{n:g.minutes})}</span>`)}</div>
        </div>
        <div class="block">
          <af-budget-share .share=${e.share} ?admin=${r}></af-budget-share>
        </div>
      </div>
    </section>`}renderPerFrame(t,e,r,i,s){const n=this.frameUses(t),l=this.pfScrub.active,c=Oe(n,l,r),d=a(r?"set.perFrame.today":"set.perFrame",{n:u(i)}),h=r?this.store.value.state.usage.used_today-i:0;return o`<div class="block" style="--kind:var(${G[s]})">
      <h3>${d} <af-help topic="help.budget.example"></af-help></h3>
      <p class="readout ${l===null?"":"on"}" aria-live="polite">${c}</p>
      <div
        class="pfs ${l===null?"":"reading"} ${this.pfSight.waiting?"wait":""}"
        role="slider"
        tabindex="0"
        aria-label=${d}
        aria-orientation="vertical"
        aria-valuemin="0"
        aria-valuemax=${t.length-1}
        aria-valuenow=${l??0}
        aria-valuetext=${c||d}
        @keydown=${f=>this.pfScrub.key(f)}
        @focus=${f=>this.pfScrub.focus(f)}
        @blur=${()=>this.pfScrub.blur()}
        @pointerleave=${f=>this.pfScrub.leave(f)}
      >
        ${t.map(({f,calls:x},y)=>o`<div
            class="pf ${y===l?"on":""}"
            @pointerenter=${m=>this.pfScrub.pointer(m,y)}
            @pointerdown=${m=>this.pfScrub.pointer(m,y)}
          >
            ${this.frameMini(f,at)}
            <span class="name">${f.info.name}</span>
            <span class="bar" aria-hidden="true"><i style="transform:scaleX(${Math.min(1,x/e)})"></i></span>
            <span class="n">${u(x)}</span>
          </div>`)}
      </div>
      ${h>0?o`<p class="calm apart-calls">${a("set.perFrame.apart",{n:u(h),total:u(i+h)})}</p>`:p}
    </div>`}frameUses(t){return t.map(({f:e,calls:r})=>({key:e.info.device_id,name:e.info.name,calls:r,last:e.status?Date.parse(e.status.observed_at):null}))}storageParts(){const t=this.store.value.state.system?.storage;if(!t)return[];const e=t.counts;return[{label:a("set.storage.originals"),bytes:t.originals,count:e?.originals,unit:"pictures"},{label:a("set.storage.variants"),bytes:t.variants,count:e?.variants,unit:"files"},{label:a("set.storage.thumbs"),bytes:t.thumbs,count:e?.thumbs,unit:"files"},{label:a("set.storage.trash"),bytes:t.trash,count:e?.trash,unit:"pictures"}]}async copyPath(t){try{await navigator.clipboard.writeText(t),this.store.value.toast(a("set.storage.copied"))}catch{this.store.value.toast(a("set.storage.copyFailed"),{tone:"red"})}}downloadZip(t){const e=document.createElement("a");e.href=t,e.rel="noopener",e.click()}renderStorage(){const{system:t,isAdmin:e,albums:r}=this.store.value.state,i=t?.storage;if(!i)return p;const s=this.storageParts(),n=this.storeScrub.active,l=Fe(s,n,i.total);return o`<section>
      <h2>${a("set.storage.title")} <af-help topic="help.library.disk" about=${a("set.storage.title")}></af-help></h2>
      <div class="group">
        <div class="store">
          <div class="store-head"><b><af-rolling-number count-in .value=${i.total} .format=${L}></af-rolling-number></b><span>${a("set.storage.total")}</span></div>
          <div
            class="store-scrub"
            role="slider"
            tabindex="0"
            aria-label=${a("set.storage.split")}
            aria-orientation="vertical"
            aria-valuemin="0"
            aria-valuemax=${s.length-1}
            aria-valuenow=${n??0}
            aria-valuetext=${l||a("set.storage.split")}
            @keydown=${c=>this.storeScrub.key(c)}
            @focus=${c=>this.storeScrub.focus(c)}
            @blur=${()=>this.storeScrub.blur()}
            @pointerleave=${c=>this.storeScrub.leave(c)}
          >
            <ul class="store-legend ${n===null?"":"reading"}">
            ${s.map((c,d)=>o`<li class=${d===n?"on":""} @pointerenter=${h=>this.storeScrub.pointer(h,d)} @pointerdown=${h=>this.storeScrub.pointer(h,d)}>
                  <span>${c.label}</span><b>${L(c.bytes)}</b>
                </li>`)}
            </ul>
          </div>
          ${l?o`<p class="readout ${n===null?"":"on"}" aria-live="polite">${l}</p>`:p}
          <p class="store-backup">${a("set.storage.backup")} <af-help topic="help.library.backup"></af-help></p>
        </div>
        <div class="rowx">
          <span>${a("set.storage.free")}</span>
          <span class="free">${i.free<tt?o`<span class="swatch low"></span>`:p}<b>${L(i.free)}</b></span>
        </div>
        <div class="rowx pathrow">
          <span>${a("set.storage.path")}</span>
          <span class="path"
            ><code>${i.path}</code>${e?o`<af-icon-button icon="copy" size="sm" label=${a("set.storage.copy")} @click=${()=>void this.copyPath(i.path)}></af-icon-button>`:p}</span
          >
        </div>
        ${e&&t.zip_url&&r.length?o`<af-menu
              label=${a("set.storage.zip")}
              .items=${r.map(c=>({id:c.id,label:`${c.name} (${c.image_ids.length})`}))}
              @af-select=${c=>this.downloadZip(t.zip_urls?.[c.detail.id]??`${t.zip_url}/${encodeURIComponent(c.detail.id)}`)}
            >
              <af-list-item slot="trigger">${a("set.storage.zip")}<af-icon slot="trailing" name="download"></af-icon></af-list-item>
            </af-menu>`:p}
        <p class="store-backup"><af-help text topic="help.library.download">${a("set.storage.downloadHelp")}</af-help> <af-help text topic="help.library.mediaBrowser">${a("set.storage.mediaHelp")}</af-help></p>
      </div>
    </section>`}frameMini(t,e){const r=ve(t.info);return o`<af-frame gen=${r.gen} size=${r.size} color=${r.color} orientation=${r.orientation} .scale=${me(r,e,ge(this.store.value.state.frames))} src=${t.current_url??""} avg-color=${t.avg_color??""} .arrival=${be(this.store.value.lastDelivery(t.info.device_id),t.confirm_stats,Date.now())}></af-frame>`}seen(t){const e=Math.max(0,this.tick-t);return e<6e4?a("set.frames.seenNow"):a("set.frames.seen",{age:Y(e)})}renderFrames(){const{frames:t}=this.store.value.state;return t.length?o`<section>
      <h2>${a("nav.frames")}</h2>
      <div class="group">
        ${t.map(e=>o`<af-list-item class="frame-row" @af-activate=${()=>ye(this,"af-navigate",`${this.basePath}/frames/${e.info.device_id}`)}>
            <span slot="leading" class="mini">${this.frameMini(e,rt)}</span>
            ${e.info.name}
            ${J(e)?o`<span slot="meta">${J(e)}</span>`:p}
            ${e.status?o`<span slot="trailing" class="seen">${this.seen(Date.parse(e.status.observed_at))}</span>`:p}
            <af-icon slot="trailing" name="next"></af-icon>
          </af-list-item>`)}
      </div>
    </section>`:p}renderAbout(){const{isAdmin:t,system:e}=this.store.value.state,r=(s,n,l,c=true)=>o`<li><a href=${s} target=${c?"_blank":p} rel=${c?"noopener noreferrer":p}><af-icon name=${l}></af-icon><span>${n}</span></a></li>`,i=(s,n,l)=>o`<li><a href=${$e(s)} target="_blank" rel="noopener noreferrer" aria-label=${a("help.aria",{label:n})}><af-icon name=${l}></af-icon><span>${n}</span><af-icon name="external"></af-icon></a></li>`;return o`<section>
      <h2>${a("set.about.title")}</h2>
      ${e?.version?o`<p class="version">${a("set.about.versionLine",{version:e.version})}</p>`:p}
      <ul class="links">
        ${i("help.home",a("set.about.docs"),"info")}
        ${i("help.automation",a("set.about.automation"),"play")}
        ${i("help.automation.examples",a("set.about.examples"),"copy")}
        ${i("help.limits",a("set.about.limits"),"alert")}
        ${e?.issues_url?r(e.issues_url,a("set.about.issues"),"alert"):p}
        ${t?o`${r(N,a("set.about.options"),"settings",false)}${r(N,a("set.about.diagnostics"),"download",false)}`:o`<li class="muted">${a("set.about.adminOnly")}</li>`}
      </ul>
    </section>`}render(){const t=this.store.value.state;if(this.toggleAttribute("narrow",this.size.value==="narrow"),t.status!=="ready")return o`<div class="col">
        <af-page-header heading=${a("nav.settings")}></af-page-header>
        <div class="grid">
          <div class="main">
            <af-skeleton style="--af-skeleton-h:var(--af-row-h)"></af-skeleton>
            <af-skeleton style="--af-skeleton-h:calc(var(--af-chart-h) * 3.5)"></af-skeleton>
          </div>
        </div>
      </div>`;const e=this.store.value.state.usage.share<=0;return o`<div class="col">
      <af-page-header heading=${a("nav.settings")}></af-page-header>
      <div class="grid">
        <div class="main">${this.renderConnection()} ${this.renderBudget()} ${e?this.renderFrames():p}</div>
        <div class="side">${this.renderStorage()} ${e?p:this.renderFrames()} ${this.renderAbout()}</div>
      </div>
    </div>`}};_.styles=[...Qe,...Ze];j([v({attribute:false})],_.prototype,"route",2);j([v()],_.prototype,"basePath",2);j([C()],_.prototype,"tick",2);_=j([D("af-view-settings")],_);export{_ as AfViewSettings,tt as STORAGE_WARN_FREE_BYTES,J as frameFacts};
