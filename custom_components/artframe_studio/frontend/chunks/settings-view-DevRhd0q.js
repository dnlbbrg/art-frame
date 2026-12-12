import{b as D,i as k,n as h,r as E,A as F,S as re,t as a,ac as de,e as pe,Q as f,f as l,j,aP as X,H as M,q as T,E as O,aQ as I,v as ue,c as p,a5 as fe,al as he,a as ve,z as me,x as Y,aR as G,a4 as ge,a0 as se,Y as be,V as ye,X as $e,Z as we,o as W,ad as xe}from"./main-BxClvDqA.js";import"./logic-U_qYk2E1.js";import{f as ke,t as Se,g as _e,b as Re,O as L,h as U,j as Ae}from"./strings-D6KazxBp.js";import"./af-page-header-CwyRjCUw.js";import"./af-rolling-number-CmVxugvq.js";import{o as q}from"./logic-DvY8Htub.js";import{S as C,i as ie,h as Ce,a as Ee,l as ne,w as Pe,b as Me,s as K,d as Te,f as Oe,K as Q,c as De}from"./budget-meter-A6aROrw_.js";import{a as Fe,u as je}from"./describe-504M25Fr.js";import{p as ze}from"./forecast-oDxdmqG-.js";var Ne=Object.defineProperty,Le=Object.getOwnPropertyDescriptor,R=(t,e,r,i)=>{for(var s=i>1?void 0:i?Le(e,r):e,n=t.length-1,o;n>=0;n--)(o=t[n])&&(s=(i?o(e,r,s):o(s))||s);return i&&s&&Ne(e,r,s),s};const oe=1e4,B=1e3,H=9500,Ue=100,qe=500,Xe=450,Ie=2e3;function Z(t){const e=Number(t);return t.trim()!==""&&Number.isInteger(e)&&e%Ue===0&&e>=B&&e<=H?e:null}function J(){return a("set.budget.shareRange",{min:f(B),max:f(H),limit:f(oe)})}let $=class extends F{constructor(){super(...arguments),this.share=0,this.admin=false,this.draft=null,this.status="idle",this.message="",this.store=new re(this),this.timer=0,this.statusTimer=0,this.saving=false}disconnectedCallback(){super.disconnectedCallback(),this.timer&&this.commit(),window.clearTimeout(this.statusTimer)}onInput(t){this.draft=t,window.clearTimeout(this.timer),this.timer=0,Z(t)!==null&&(this.status==="error"&&(this.status="idle"),this.timer=window.setTimeout(()=>void this.commit(),Xe))}async commit(){window.clearTimeout(this.timer),this.timer=0;const t=this.draft;if(t===null||this.saving)return;const e=Z(t);if(e===null){this.show("error",J());return}if(e===this.share){this.draft=null;return}this.saving=true;try{await this.store.value.actions.setShare(e),this.draft===t&&(this.draft=null),this.show("saved",a("set.budget.shareSaved"))}catch(r){this.show("error",r instanceof de&&r.code==="invalid_format"?J():a("set.budget.shareFailed",{reason:pe(r)}))}finally{this.saving=false}}show(t,e){this.status=t,this.message=e,window.clearTimeout(this.statusTimer),t==="saved"&&(this.statusTimer=window.setTimeout(()=>this.status="idle",Ie))}render(){const t=l`<p>${a("set.budget.account",{share:f(this.share),limit:f(oe)})}</p>`;return this.admin?l`${t}
      <af-field
        variant="value"
        type="number"
        stepper
        chars="5"
        label=${a("set.budget.shareLabel")}
        unit=${a("set.budget.shareUnit")}
        .min=${B}
        .max=${H}
        .step=${qe}
        .value=${this.draft??String(this.share)}
        ?error=${this.status==="error"}
        @af-input=${e=>this.onInput(e.detail)}
        @af-commit=${()=>void this.commit()}
        @focusout=${()=>void this.commit()}
      ></af-field>
      <p class="line ${this.status}" role="status" aria-live="polite">${this.status==="idle"?a("set.budget.shareElsewhere"):this.message}</p>`:t}};$.styles=[D,k`:host{display: flex;flex-direction: column;align-items: flex-start;gap: var(--af-space-3);}p{margin: 0;font: var(--af-type-meta);color: var(--af-text-2);text-wrap: pretty;}.line{margin-top: calc(-1 * var(--af-space-2));color: var(--af-text-3);}.line.saved{color: var(--af-success-text);}.line.error{color: var(--af-danger-text);}`];R([h({type:Number})],$.prototype,"share",2);R([h({type:Boolean})],$.prototype,"admin",2);R([E()],$.prototype,"draft",2);R([E()],$.prototype,"status",2);R([E()],$.prototype,"message",2);$=R([j("af-budget-share")],$);const le=k`:host{--kind: var(--af-chart-status);}:host([kind="confirm"]){--kind: var(--af-chart-confirm);}:host([kind="command"]){--kind: var(--af-chart-command);}`,V=k`.readout{margin: 0 0 var(--af-space-2);min-height: 1lh;font: var(--af-type-meta);color: var(--af-text-2);font-variant-numeric: tabular-nums;text-wrap: pretty;}.readout.on{color: var(--af-text);}@container (width < 480px){.readout{min-height: 2lh;}}[role="slider"]{touch-action: pan-y;cursor: crosshair;}`,Be=[D,le,V,k`:host{display: block;--curve-h: var(--af-chart-h);}.wrap{container-type: inline-size;}.plot{position: relative;height: var(--curve-h);margin-top: var(--af-space-5);border-bottom: var(--af-border);}@container (width < 480px){.plot{height: calc(var(--af-chart-h) - var(--af-space-8));}}.scale{position: absolute;left: 0;right: 0;top: 0;border-top: var(--af-line-w) dashed var(--af-line-strong);}.scale.mid{top: 50%;border-top-style: dotted;border-top-color: var(--af-line);}.scale span.off{visibility: hidden;}.scale span{position: absolute;right: 0;bottom: var(--af-space-0);font: var(--af-type-tick);color: var(--af-text-3);background: var(--af-surface-raised);padding-left: var(--af-space-1);font-variant-numeric: tabular-nums;}.cols{position: absolute;inset: 0;display: grid;grid-template-columns: repeat(24, 1fr);gap: var(--af-space-0);align-items: end;}.col{position: relative;height: 100%;display: flex;align-items: flex-end;}.col i{display: block;width: 100%;min-height: var(--af-line-w);background: var(--kind);transform-origin: bottom;transition: opacity var(--af-dur-fast) var(--af-ease-std);}.col.now i{box-shadow: inset 0 var(--af-rule-w) var(--af-text);}.col.later i{min-height: 0;height: var(--af-line-w);background: var(--af-line-strong);}.wait .col i{transform: scaleY(0);}.reading .col:not(.on) i{opacity: var(--af-chart-dim);}.cross{position: absolute;top: 0;bottom: 0;width: 0;border-left: var(--af-line-w) solid var(--af-text-2);pointer-events: none;}.flag{position: absolute;transform: translate(-50%, calc(-1 * var(--af-space-1)));padding: 0 var(--af-space-1);border-radius: var(--af-radius-xs);background: var(--af-surface-inverse);color: var(--af-text-on-inverse);font: var(--af-type-caption);font-weight: var(--af-weight-strong);font-variant-numeric: tabular-nums;white-space: nowrap;pointer-events: none;translate: 0 -100%;}.flag.start{transform: translate(0, calc(-1 * var(--af-space-1)));}.flag.end{transform: translate(-100%, calc(-1 * var(--af-space-1)));}.nowclip{position: absolute;inset: 0;overflow: hidden;pointer-events: none;}.nowline{position: absolute;inset: 0;pointer-events: none;transition: transform var(--af-dur-slow) var(--af-ease-out);}.nowline::before{content: "";position: absolute;top: 0;bottom: 0;left: 0;border-left: var(--af-line-w) dashed var(--af-text);}.axis{position: relative;height: var(--af-space-4);font: var(--af-type-tick);color: var(--af-text-3);font-variant-numeric: tabular-nums;}.axis span{position: absolute;top: var(--af-space-0);transform: translateX(-50%);}.axis span:first-child{transform: none;}.axis span:last-child{transform: translateX(-100%);}@media (prefers-reduced-motion: reduce){.wait .col i{transform: none;}.col i, .nowline{transition: none;}}`],He=[D,le,V,k`:host{display: block;}.wrap{container-type: inline-size;}.days{display: grid;grid-template-columns: repeat(7, minmax(0, 1fr));gap: var(--af-space-2);}.d{display: flex;flex-direction: column;gap: var(--af-space-1);min-width: 0;font: var(--af-type-meta);color: var(--af-text-2);font-variant-numeric: tabular-nums;transition: opacity var(--af-dur-fast) var(--af-ease-std);}.d.today{color: var(--af-text);font-weight: var(--af-weight-strong);}.reading .d:not(.on){opacity: var(--af-chart-dim);}.d.on{color: var(--af-text);}.bar{height: var(--af-mark);background: var(--af-line);overflow: hidden;}.bar i{display: block;height: 100%;background: var(--kind);transform-origin: left;transition: transform var(--af-dur-slow) var(--af-ease-out);}.wait .bar i{transform: scaleX(0) !important;transition: none;}.today .bar i{background: var(--af-text);}.d.tight .bar i{background: var(--af-warning);}.d.over .bar i{background: var(--af-danger);}.n{white-space: nowrap;font: var(--af-type-tick);}.today .n{color: var(--af-text);}.d.tight .n{color: var(--af-warning-text);}.d.over .n{color: var(--af-danger-text);}@media (prefers-reduced-motion: reduce){.bar i, .d{transition: none;}.wait .bar i{transform: none;}}`];var Ve=Object.defineProperty,Ye=Object.getOwnPropertyDescriptor,m=(t,e,r,i)=>{for(var s=i>1?void 0:i?Ye(e,r):e,n=t.length-1,o;n>=0;n--)(o=t[n])&&(s=(i?o(e,r,s):o(s))||s);return i&&s&&Ve(e,r,s),s};function ee(t){const e=Math.max(0,...t);if(e<=0)return 0;const r=10**Math.floor(Math.log10(e));return([1,2,2.5,5,10].find(s=>s*r>=e)??10)*r}const P=24,Ge=2;function We(t,e){if(t<=0)return 0;const r=(e+Ge)/P;return r<=0?P:Math.min(P,Math.ceil(t/r))}function Ke(t,e,r,i){if(r<=0)return false;const s=P-i;return!t.some((n,o)=>o>=s&&o<=e&&n/r>=.5)}let y=class extends F{constructor(){super(...arguments),this.hourly=[],this.kind="status",this.share=5e3,this.hour=0,this.minute=0,this.midCovered=3,this.scrub=new C(this,()=>this.hourly.length===24?24:0,()=>this.hour),this.sight=new X(this,()=>this.hourly.length===24,()=>this.renderRoot.querySelector(".plot"),()=>this.enter()),this.drawn=[],this.resize=new ResizeObserver(()=>this.measureMid())}connectedCallback(){super.connectedCallback(),this.hasUpdated&&this.updateComplete.then(()=>this.observe())}disconnectedCallback(){super.disconnectedCallback(),this.resize.disconnect()}enter(){this.renderRoot.querySelectorAll(".col:not(.later) i").forEach((t,e)=>{M(t,[{transform:"scaleY(0)"},{transform:"none"}],{duration:T.slow,easing:O.out,delay:e*I.chart,fill:"backwards"})})}updated(t){this.observe();const e=this.heights();this.sight.entered&&!ue()&&(t.has("hourly")||t.has("hour"))&&this.drawn.length===24&&this.renderRoot.querySelectorAll(".col i").forEach((r,i)=>{const s=this.drawn[i]??0,n=e[i]??0;n<=0||Math.abs(s-n)<.001||M(r,[{transform:`scaleY(${s/n})`},{transform:"none"}],{duration:T.slow,easing:O.out})}),this.drawn=e}heights(){if(this.hourly.length!==24)return[];const t=ee(this.hourly.slice(0,this.hour+1));return this.hourly.map((e,r)=>r<=this.hour&&t>0?e/t:0)}observe(){for(const t of this.renderRoot.querySelectorAll(".plot, .scale.mid span"))this.resize.observe(t)}measureMid(){const t=this.renderRoot.querySelector(".plot"),e=this.renderRoot.querySelector(".scale.mid span"),r=t?.getBoundingClientRect().width??0;if(!e||r<=0)return;const i=We(e.getBoundingClientRect().width,r);i!==this.midCovered&&(this.midCovered=i)}at(t){const e=t.currentTarget.getBoundingClientRect();return ie(t.clientX-e.left,e.width,24)}render(){if(this.hourly.length!==24)return p;const t=this.hourly.slice(0,this.hour+1),e=ee(t),r=t.reduce((d,u)=>d+u,0),i=this.scrub.active,s=i===null?null:Ce(this.hourly,i,this.hour),n=Ee(this.hourly,i,this.hour,this.share),o=d=>(d+.5)/24*100,c=d=>e>0?d/e*100:0;return l`<div class="wrap">
      <p class="readout ${i===null?"":"on"}" aria-live="polite">${n}</p>
      <div
        class="plot"
        role="slider"
        tabindex="0"
        aria-label=${a("set.curve.aria",{used:f(r),share:f(this.share)})}
        aria-valuemin="0"
        aria-valuemax="23"
        aria-valuenow=${i??this.hour}
        aria-valuetext=${n||a("set.curve.aria",{used:f(r),share:f(this.share)})}
        @pointermove=${d=>this.scrub.pointer(d,this.at(d))}
        @pointerdown=${d=>this.scrub.pointer(d,this.at(d))}
        @pointerleave=${d=>this.scrub.leave(d)}
        @keydown=${d=>this.scrub.key(d)}
        @focus=${d=>this.scrub.focus(d)}
        @blur=${()=>this.scrub.blur()}
      >
        ${r>0?l`<div class="scale"><span>${a("set.curve.scale",{n:f(e)})}</span></div>
              <div class="scale mid"><span class=${Ke(this.hourly,this.hour,e,this.midCovered)?"":"off"}>${f(e/2)}</span></div>`:p}
        <div class="cols ${i===null?"":"reading"} ${this.sight.waiting?"wait":""}">
          ${this.hourly.map((d,u)=>l`<div class="col ${u===this.hour?"now":u>this.hour?"later":""} ${u===i?"on":""}">
                ${r===0?p:u<=this.hour?l`<i style="height:${c(d)}%"></i>`:l`<i></i>`}
              </div>`)}
        </div>
        <div class="nowclip" aria-hidden="true"><div class="nowline" style="transform:translateX(${(this.hour+Math.min(59,Math.max(0,this.minute))/60)/24*100}%)"></div></div>
        ${s?l`<div class="cross" aria-hidden="true" style="left:${o(s.hour)}%"></div>
              ${s.state==="later"?p:l`<span class="flag ${s.hour<2?"start":s.hour>21?"end":""}" aria-hidden="true" style="left:${o(s.hour)}%;top:${100-Math.min(100,c(s.calls))}%"
                    >${f(s.calls)}</span
                  >`}`:p}
      </div>
      <div class="axis" aria-hidden="true">${[0,6,12,18,24].map(d=>l`<span style="left:${d/24*100}%">${String(d).padStart(2,"0")}</span>`)}</div>
    </div>`}};y.styles=Be;m([h({attribute:false})],y.prototype,"hourly",2);m([h({reflect:true})],y.prototype,"kind",2);m([h({type:Number})],y.prototype,"share",2);m([h({type:Number})],y.prototype,"hour",2);m([h({type:Number})],y.prototype,"minute",2);m([E()],y.prototype,"midCovered",2);y=m([j("af-day-curve")],y);let S=class extends F{constructor(){super(...arguments),this.history=[],this.kind="status",this.today="",this.scrub=new C(this,()=>this.history.length,()=>this.history.length-1),this.sight=new X(this,()=>this.history.length>0,()=>this.renderRoot.querySelector(".days"),()=>this.enter())}enter(){this.renderRoot.querySelectorAll(".bar i").forEach((t,e)=>{M(t,[{transform:"scaleX(0)"},{transform:t.style.transform||"none"}],{duration:T.slow,easing:O.out,delay:e*I.list,fill:"backwards"})})}at(t){const e=t.currentTarget.getBoundingClientRect();return ie(t.clientX-e.left,e.width,this.history.length)}render(){if(this.history.length===0)return p;const t=new Intl.DateTimeFormat(fe(),{weekday:"short"}),e=this.today||ne(new Date),r=this.scrub.active,i=Pe(this.history,r);return l`<div class="wrap">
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
        ${this.history.map((s,n)=>{const o=s.share>0?s.used/s.share:0,c=o>=1?"over":o>=.85?"tight":"",d=t.format(new Date(`${s.day}T12:00:00`)).replace(".","");return l`<div class="d ${s.day===e?"today":""} ${c} ${n===r?"on":""}">
            <span>${d}</span>
            <span class="bar"><i style="transform:scaleX(${Math.min(1,o)})"></i></span>
            <span class="n">${f(s.used)}</span>
          </div>`})}
      </div>
    </div>`}};S.styles=He;m([h({attribute:false})],S.prototype,"history",2);m([h({reflect:true})],S.prototype,"kind",2);m([h()],S.prototype,"today",2);S=m([j("af-week-strip")],S);const Qe=[D,he,V,k`:host{display: block;}.col{container-type: inline-size;}.grid{display: grid;grid-template-columns: minmax(0, 1fr);row-gap: var(--af-space-12);}@container (width >= 1000px){.grid{grid-template-columns: minmax(0, 2fr) minmax(var(--af-ticket-w), 1fr);column-gap: var(--af-space-12);align-items: start;}}.main, .side{display: flex;flex-direction: column;gap: var(--af-space-12);min-width: 0;}:host([narrow]) af-page-header{margin-bottom: 0;}:host([narrow]) .grid, :host([narrow]) .main, :host([narrow]) .side{row-gap: var(--af-space-8);}.main{gap: var(--af-space-6);}section{min-width: 0;}h2{margin: 0 0 var(--af-info-head-gap);font: var(--af-type-section);}.group{background: var(--af-surface-raised);border: var(--af-border);border-radius: var(--af-radius-md);}:host([narrow]) .group, :host([narrow]) .instrument{border-left: 0;border-right: 0;border-radius: 0;margin: 0 calc(-1 * var(--af-gutter));background: transparent;}:host([narrow]) .main > section:first-child .group{margin-top: calc(-1 * var(--af-page-top));border-top: 0;}.rowx{display: flex;align-items: center;justify-content: space-between;gap: var(--af-space-4);min-height: var(--af-row-h);padding: var(--af-space-2) var(--af-space-4);border-bottom: var(--af-border);text-decoration: none;color: inherit;font: var(--af-type-ui);transition: var(--af-state-transition);}.rowx:last-child{border-bottom: 0;}.rowx .l{display: flex;align-items: center;gap: var(--af-space-3);min-width: 0;}.fact{display: flex;justify-content: space-between;gap: var(--af-space-4);padding: var(--af-space-2) 0;font: var(--af-type-ui);}.rowx .r, .fact .r{flex: none;color: var(--af-text-2);font: var(--af-type-meta);text-align: right;}.rowx .r.warn, .fact .r.warn{color: var(--af-warning-text);}.rowx small{display: block;font: var(--af-type-meta);color: var(--af-text-2);}.rowx b{font: var(--af-type-ui);display: block;white-space: nowrap;overflow: hidden;text-overflow: ellipsis;}.instrument{container-type: inline-size;padding: var(--af-space-6);background: var(--af-surface-raised);border: var(--af-border);border-radius: var(--af-radius-md);}:host([narrow]) .instrument{padding: var(--af-space-4);}.hero{display: flex;flex-wrap: nowrap;align-items: baseline;justify-content: space-between;gap: var(--af-space-4);margin-bottom: var(--af-space-3);}.big{display: flex;align-items: baseline;gap: var(--af-space-2);min-width: 0;font: var(--af-type-title);}.big af-rolling-number[level="tight"]{--af-roll-color: var(--af-warning-text);}.big af-rolling-number[level="over"]{--af-roll-color: var(--af-danger-text);}.big span{font-weight: var(--af-weight-regular);}.countdown{flex: none;font: var(--af-type-meta);color: var(--af-text-2);font-variant-numeric: tabular-nums;text-align: right;white-space: nowrap;}.countdown b{white-space: nowrap;color: var(--af-text);font-weight: var(--af-weight-strong);}@container (width < 600px){.hero{flex-direction: column;gap: var(--af-space-1);}.big{flex-wrap: wrap;column-gap: var(--af-space-2);}.countdown{text-align: left;white-space: normal;}}.calm{margin: 0 0 var(--af-space-2);font: var(--af-type-meta);color: var(--af-text-2);}.register{display: grid;grid-template-columns: minmax(0, 1fr);column-gap: var(--af-space-8);margin: var(--af-space-4) 0 0;padding: 0;list-style: none;}@container (width >= 600px){.register{grid-template-columns: repeat(2, minmax(0, 1fr));}}.register li{display: grid;grid-template-columns: var(--af-mark) minmax(0, 1fr) auto;align-items: baseline;gap: var(--af-space-2);padding: var(--af-space-2) 0;border-top: var(--af-border);font: var(--af-type-ui);}.register li .swatch{align-self: start;margin-top: calc((1lh - var(--af-mark)) / 2);}.register li .swatch.reserve{background: var(--af-chart-reserve);box-shadow: inset var(--af-rule-w) 0 var(--af-chart-command), inset 0 0 0 var(--af-line-w) var(--af-chart-command);}.register li .swatch.own{visibility: hidden;}.register li .lab{display: flex;flex-direction: column;min-width: 0;}.register li .lab af-help{margin-inline-start: var(--af-space-1);}.register li small{min-width: 0;font: var(--af-type-meta);color: var(--af-text-3);text-wrap: pretty;}.register li b{font-weight: var(--af-weight-strong);font-variant-numeric: tabular-nums;text-align: right;}`],Ze=[k`.register li b small{display: block;font: var(--af-type-meta);color: var(--af-text-3);}.register li{transition: opacity var(--af-dur-fast) var(--af-ease-std);}.register.reading li:not(.on){opacity: var(--af-chart-dim);}.register li.apart{color: var(--af-text-2);}.block{margin-top: var(--af-space-6);padding-top: var(--af-space-4);border-top: var(--af-border);}.block h3{margin: 0 0 var(--af-space-3);font: var(--af-type-sub);}.takt p{margin: 0 0 var(--af-space-2);font: var(--af-type-ui);}.tiers{display: flex;flex-wrap: wrap;gap: var(--af-space-1) var(--af-space-4);font: var(--af-type-meta);color: var(--af-text-3);}.tiers .on{color: var(--af-text);font-weight: var(--af-weight-strong);}.pf{display: grid;grid-template-columns: var(--af-icon-lg) minmax(0, var(--af-frame-mini)) minmax(0, 1fr) var(--af-thumb-md);align-items: center;gap: var(--af-space-3);min-height: var(--af-thumb-xs);font: var(--af-type-ui);}.pf .name{white-space: nowrap;overflow: hidden;text-overflow: ellipsis;}.pf .bar{height: var(--af-space-1);background: var(--af-line);overflow: hidden;}.pf .bar i{display: block;height: 100%;background: var(--kind);transform-origin: left center;transition: transform var(--af-dur-slow) var(--af-ease-out);}.pf .n{text-align: right;font: var(--af-type-meta);color: var(--af-text-2);font-variant-numeric: tabular-nums;}.pfs .pf{transition: opacity var(--af-dur-fast) var(--af-ease-std);}.pfs.reading .pf:not(.on){opacity: var(--af-chart-dim);}.pfs.wait .bar i{transform: scaleX(0) !important;transition: none;}.store{padding: var(--af-space-4);border-bottom: var(--af-border);}.store-head{display: flex;align-items: baseline;gap: var(--af-space-2);margin-bottom: var(--af-space-3);}.store-head b{font: var(--af-type-figure);font-variant-numeric: tabular-nums;letter-spacing: var(--af-track-figure);}.store-head span{font: var(--af-type-meta);color: var(--af-text-2);}.store-backup{margin: var(--af-space-3) 0 0;font: var(--af-type-meta);color: var(--af-text-2);}.group > .store-backup{margin: 0;padding: var(--af-space-3) var(--af-space-4) var(--af-space-4);}.free{display: inline-flex;align-items: center;gap: var(--af-space-2);font-variant-numeric: tabular-nums;}.swatch.low{--swatch: var(--af-warning);}.store-legend{display: grid;margin: 0;padding: 0;list-style: none;font: var(--af-type-ui);color: var(--af-text-2);}.store-legend li{display: flex;align-items: baseline;justify-content: space-between;gap: var(--af-space-4);padding: var(--af-space-1) 0;}.store-legend b{color: var(--af-text);font-weight: var(--af-weight-strong);font-variant-numeric: tabular-nums;}.store-legend li{transition: opacity var(--af-dur-fast) var(--af-ease-std);}.store-legend.reading li:not(.on){opacity: var(--af-chart-dim);}.meter-read{margin: var(--af-space-3) 0 0;}.store .readout{margin: var(--af-space-2) 0 0;}.seen{font: var(--af-type-meta);color: var(--af-text-2);white-space: nowrap;font-variant-numeric: tabular-nums;}:host([narrow]) .seen{display: none;}.rowx.pathrow{flex-wrap: wrap;row-gap: 0;}.path{display: flex;align-items: center;gap: var(--af-space-2);min-width: 0;margin-left: auto;}.path code{min-width: 0;font: var(--af-type-meta);color: var(--af-text-2);overflow-wrap: anywhere;}af-menu{display: block;}.group > af-list-item + af-list-item{border-top: var(--af-border);}.mini{display: grid;place-items: center;width: var(--af-thumb-sm);}.version{margin: calc(-1 * var(--af-space-2)) 0 var(--af-space-3);font: var(--af-type-meta);color: var(--af-text-2);font-variant-numeric: tabular-nums;}.links{margin: 0;padding: 0;list-style: none;}.links a, .links af-list-item{margin: 0 calc(-1 * var(--af-space-4));}.links a{display: flex;align-items: center;gap: var(--af-space-3);min-height: var(--af-row-h);padding: var(--af-row-pad-y) var(--af-space-4);color: var(--af-text);font: var(--af-type-ui);text-decoration: none;transition: var(--af-state-transition);}@media (hover: hover){.links a:hover{background: var(--af-layer-hover);}}.links a:active{background: var(--af-layer-pressed);}.links a af-icon{color: var(--af-text-2);}.links a span{flex: 1;}.links .muted{min-height: var(--af-target-min);display: flex;align-items: center;font: var(--af-type-meta);color: var(--af-text-2);}@media (prefers-reduced-motion: reduce){.pf .bar i, .pfs .pf, .register li, .store-legend li{transition: none;}.pfs.wait .bar i{transform: none;}}`];var Je=Object.defineProperty,et=Object.getOwnPropertyDescriptor,z=(t,e,r,i)=>{for(var s=i>1?void 0:i?et(e,r):e,n=t.length-1,o;n>=0;n--)(o=t[n])&&(s=(i?o(e,r,s):o(s))||s);return i&&s&&Je(e,r,s),s};const tt=5e9,te=[{id:"active",minutes:5},{id:"calm",minutes:15},{id:"tight",minutes:30}];function ae(t){const e=q(t.info,"online_status")?t.status?.online:null,r=q(t.info,"battery")?t.status?.battery:null;return[t.info.generation?a("set.frames.gen",{n:t.info.generation}):"",e===true?a("frame.online"):e===false?a("frame.offline"):"",typeof r=="number"&&e!==false?a("frame.battery",{percent:se(r)}):""].filter(Boolean).join(", ")}const at=24,rt=40;let _=class extends F{constructor(){super(...arguments),this.basePath="",this.store=new re(this),this.size=new ve(this),this.tick=Date.now(),this.timer=0,this.activity=new me(this,{activate:()=>{this.tick=this.clock(),this.timer=window.setInterval(()=>this.tick=this.clock(),3e4)},deactivate:()=>window.clearInterval(this.timer)}),this.pfScrub=new C(this,()=>this.perFrame().rows.length,()=>0,()=>[this.renderRoot.querySelector(".pfs")]),this.storeScrub=new C(this,()=>this.storageParts().length,()=>0,()=>[this.renderRoot.querySelector(".store-scrub")]),this.regScrub=new C(this,()=>this.registerParts().length,()=>0,()=>[this.renderRoot.querySelector("af-budget-meter"),this.renderRoot.querySelector(".register")]),this.pfSight=new X(this,()=>this.store.value.state.status==="ready"&&this.perFrame().rows.length>0,()=>this.renderRoot.querySelector(".pfs"),()=>this.renderRoot.querySelectorAll(".pfs .bar i").forEach((t,e)=>{M(t,[{transform:"scaleX(0)"},{transform:t.style.transform||"none"}],{duration:T.slow,easing:O.out,delay:e*I.list,fill:"backwards"})}))}clock(){try{return this.store.value.now()}catch{return Date.now()}}lastAnswer(){const t=this.store.value.state.frames.flatMap(e=>e.status?[Date.parse(e.status.observed_at)]:[]);return t.length?Math.max(...t):null}renderConnection(){const t=this.store.value.state,e=!t.connected,r=t.isAdmin&&t.appConnection==="needs_login",i=!e&&!r,s=e?a("set.conn.lostShort"):r?a("set.conn.appFailed"):a("set.conn.ok"),n=this.lastAnswer();return l`<section aria-label=${a("set.conn.title")}>
      ${e?l`<af-empty tier="section" headline=${n?a("set.conn.lost.text",{time:Y(n)}):a("set.conn.lost.noTime")}></af-empty>`:p}
      <div class="group">
        <af-list-item expandable>
          <span slot="leading" class="swatch" style="--swatch:var(${i?"--af-success":"--af-warning"})"></span>
          <b>${s}</b>
          <span slot="trailing">${a("action.details")}</span>
          <div slot="detail">
            <div class="fact">
              <span>${a("set.conn.cloud")}</span>
              <span class="r">${e?a("set.conn.lostShort"):n?a("set.conn.lastAnswer",{age:G(Math.max(0,this.tick-n))}):a("set.conn.connected")}${e?l` <af-help topic="help.error.cannotConnect" about=${a("set.conn.cloud")}></af-help>`:p}</span>
            </div>
            ${this.renderReachable()}
            <div class="fact">
              <span>${a("set.conn.app")}</span>
              <span class="r ${r?"warn":""}">${r?l`${a("set.conn.signedOut")} <a href=${ge}>${a("banner.appAuthAction")}</a>`:a("set.conn.connected")}
                <af-help topic=${r?"help.error.appLoginExpired":t.isAdmin?"help.options.app":"help.setup.appAccount"} about=${a("set.conn.app")}></af-help
              ></span>
            </div>
          </div>
        </af-list-item>
      </div>
    </section>`}renderReachable(){const t=this.store.value.state.frames.filter(r=>q(r.info,"online_status")&&typeof r.status?.online=="boolean");if(!t.length)return p;const e=t.filter(r=>r.status?.online===true).length;return l`<div class="fact">
      <span>${a("set.conn.frames")}</span>
      <span class="r ${e<t.length?"warn":""}">${a("set.conn.framesOf",{n:f(e),total:f(t.length)})}</span>
    </div>`}perFrame(){const{usage:t,rotations:e,places:r,frames:i}=this.store.value.state;if(t.by_device){const o=t.by_device;return{rows:i.map(c=>({f:c,calls:o[c.info.device_id]??0})),total:Math.max(1,t.used_today),counted:true}}const s=e.filter(ke).map(o=>({r:o,ids:Se(o,r,e)})),n=i.map(o=>({f:o,calls:s.reduce((c,{r:d,ids:u})=>u.includes(o.info.device_id)?c+_e(d,1):c,0)}));return{rows:n,total:Math.max(1,n.reduce((o,c)=>o+c.calls,0)),counted:false}}registerParts(){const{usage:t}=this.store.value.state;return[...t.by_kind?["used","confirm","command"]:["used"],"reserve",...t.app_calls!==void 0?[null]:[]]}onMeterRead(t){const e=t.detail===null?-1:this.registerParts().indexOf(t.detail);this.regScrub.set(e<0?null:e)}budgetReadout(t){const e=this.regScrub.active;if(e===null)return Me(t.used_today,t.share,t.reserve);const r=this.registerParts()[e],i=t.by_kind;if(r===void 0)return"";if(r===null)return a("set.read.app",{label:a("set.reg.appLabel"),n:f(t.app_calls??0),hint:a("set.reg.app")});const s={used:[i?"budget.seg.used":"set.budget.used",i?i.status:t.used_today,"set.reg.status"],confirm:["budget.seg.confirm",i?.confirm??0,"set.reg.confirm"],command:["budget.seg.command",i?.command??0,"set.reg.command"],reserve:["set.budget.reserve",t.reserve,"set.reg.reserve"]},[n,o,c]=s[r]??["",0,""];return a("set.reg.tip",{label:a(n),n:f(o),pct:K(o,t.share),hint:a(c)})}renderRegister(t){const e=t.by_kind,r=this.regScrub.active;let i=0;const s=(o,c,d,u,g="",w=true,b)=>{const A=i++;return l`<li
        class="${g} ${A===r?"on":""}"
        @pointerenter=${x=>this.regScrub.pointer(x,A)}
        @pointerdown=${x=>this.regScrub.pointer(x,A)}
        @pointerleave=${x=>this.regScrub.leave(x)}
      >
        ${o}<span class="lab"><span>${c}${b?l`<af-help topic=${b} about=${c}></af-help>`:p}</span>${d?l`<small>${d}</small>`:p}</span><b>${f(u)}${w?l`<small>${K(u,t.share)}</small>`:p}</b>
      </li>`},n=o=>l`<span class="swatch ${o}" style="--swatch:var(${Q[o]})"></span>`;return l`<ul class="register ${r===null?"":"reading"}" aria-label=${a("set.budget.legend")}>
      ${e?l`${s(n("status"),a("budget.seg.used"),a("set.reg.status"),e.status,"",true,"help.budget.counts")}${s(n("confirm"),a("budget.seg.confirm"),a("set.reg.confirm"),e.confirm)}${s(n("command"),a("budget.seg.command"),a("set.reg.command"),e.command)}`:s(n("status"),a("set.budget.used"),"",t.used_today,"",true,"help.budget.counts")}
      ${s(l`<span class="swatch reserve"></span>`,a("set.budget.reserve"),"",t.reserve,"",true,"help.budget.share")}
      ${t.app_calls!==void 0?s(l`<span class="swatch own"></span>`,a("set.reg.appLabel"),a("set.reg.app"),t.app_calls,"apart",false):p}
    </ul>`}renderBudget(){const t=this.store.value,{usage:e,isAdmin:r}=t.state;if(e.share<=0)return l`<section class="budget">
        <h2>${a("set.budget.title")}</h2>
        <af-inline-error headline=${a("set.budget.unavailable")} message=${a("set.budget.unavailable.text")} @af-retry=${()=>void t.retry()}></af-inline-error>
      </section>`;const i=new Date(this.tick),s=t.usageFraction(),n=t.budgetExhausted(),o=n||Re(e.used_today,e.share)==="over"?"over":s>=.85?"tight":"ok",c=ze(e.used_today,e.share,e.projected,i),d=c?c.over&&c.runOut?a("set.budget.runOut",{time:Y(c.runOut)}):c.over?a("set.budget.overShare",{n:f(c.value)}):a("set.budget.projected",{n:f(c.value)}):"",u=n?null:Ae(s),{rows:g,total:w,counted:b}=this.perFrame(),A=g.reduce((v,ce)=>v+ce.calls,0),x=Fe(i),N=Te(e.by_kind);return l`<section class="budget">
      <h2>${a("set.budget.title")} <af-help topic="help.budget" about=${a("term.budget")}></af-help></h2>
      ${n?l`<af-empty tier="section" headline=${a("sched.exhausted.text",{left:je(i)})}>
            ${r?l`<af-button variant="quiet" icon="external" href=${L}>${a("sched.exhausted.action")}</af-button>`:p}
            <af-help text topic="help.repair.budgetExhausted" about=${a("term.budgetExhausted")}></af-help>
          </af-empty>`:p}
      <div class="instrument">
        <div class="hero">
          <div class="big">
            <af-rolling-number count-in .value=${e.used_today} level=${o}></af-rolling-number>
            <span>${a("set.budget.of",{share:f(e.share)})}</span>
          </div>
          ${n?p:l`<div class="countdown">${a("set.budget.newDayLead")} <b>${x}</b></div>`}
        </div>
        ${e.used_today===0?l`<p class="calm">${a("set.budget.none")}</p>`:p}
        <af-budget-meter
          scale
          .used=${e.used_today}
          .share=${e.share}
          .reserve=${e.reserve}
          .projected=${c?c.at:null}
          projection-label=${d}
          ?projection-over=${c?.over??false}
          .kinds=${e.by_kind??null}
          level=${o}
          .highlight=${this.regScrub.active===null?null:this.registerParts()[this.regScrub.active]??null}
          @af-read=${v=>this.onMeterRead(v)}
          @pointerdown=${v=>this.regScrub.pointer(v,null)}
          readout
        ></af-budget-meter>
        <p class="readout meter-read ${this.regScrub.active===null?"":"on"}" aria-live="polite">${this.budgetReadout(e)}</p>
        ${this.renderRegister(e)}
        ${e.hourly?.length===24?l`<div class="block">
              <h3>${a("set.curve.title")}</h3>
              <af-day-curve kind=${N} .hourly=${e.hourly} .share=${e.share} .hour=${i.getHours()} .minute=${i.getMinutes()}></af-day-curve>
            </div>`:p}
        ${e.history?.length?l`<div class="block">
              <h3>${a("set.week.title")}</h3>
              <af-week-strip kind=${N} .history=${e.history} .today=${ne(i)}></af-week-strip>
            </div>`:p}
        ${g.length?this.renderPerFrame(g,w,b,b?e.used_today:A,N):p}
        <div class="takt block">
          <p>${a(n?"set.takt.now.exhausted":`set.takt.now.${u}`,{n:te.find(v=>v.id===u)?.minutes??0})} <af-help topic="help.budget.polling"></af-help></p>
          <div class="tiers">${te.map(v=>l`<span class=${v.id===u?"on":""}>${a(`set.takt.tier.${v.id}`,{n:v.minutes})}</span>`)}</div>
        </div>
        <div class="block">
          <af-budget-share .share=${e.share} ?admin=${r}></af-budget-share>
        </div>
      </div>
    </section>`}renderPerFrame(t,e,r,i,s){const n=this.frameUses(t),o=this.pfScrub.active,c=Oe(n,o,e,r),d=a(r?"set.perFrame.today":"set.perFrame",{n:f(i)});return l`<div class="block" style="--kind:var(${Q[s]})">
      <h3>${d} <af-help topic="help.budget.example"></af-help></h3>
      <p class="readout ${o===null?"":"on"}" aria-live="polite">${c}</p>
      <div
        class="pfs ${o===null?"":"reading"} ${this.pfSight.waiting?"wait":""}"
        role="slider"
        tabindex="0"
        aria-label=${d}
        aria-orientation="vertical"
        aria-valuemin="0"
        aria-valuemax=${t.length-1}
        aria-valuenow=${o??0}
        aria-valuetext=${c||d}
        @keydown=${u=>this.pfScrub.key(u)}
        @focus=${u=>this.pfScrub.focus(u)}
        @blur=${()=>this.pfScrub.blur()}
        @pointerleave=${u=>this.pfScrub.leave(u)}
      >
        ${t.map(({f:u,calls:g},w)=>l`<div
            class="pf ${w===o?"on":""}"
            @pointerenter=${b=>this.pfScrub.pointer(b,w)}
            @pointerdown=${b=>this.pfScrub.pointer(b,w)}
          >
            ${this.frameMini(u,at)}
            <span class="name">${u.info.name}</span>
            <span class="bar" role="img" aria-label=${se(g/e*100)}><i style="transform:scaleX(${Math.min(1,g/e)})"></i></span>
            <span class="n">${f(g)}</span>
          </div>`)}
      </div>
    </div>`}frameUses(t){return t.map(({f:e,calls:r})=>({key:e.info.device_id,name:e.info.name,calls:r,last:e.status?Date.parse(e.status.observed_at):null}))}storageParts(){const t=this.store.value.state.system?.storage;if(!t)return[];const e=t.counts;return[{label:a("set.storage.originals"),bytes:t.originals,count:e?.originals,unit:"pictures"},{label:a("set.storage.variants"),bytes:t.variants,count:e?.variants,unit:"files"},{label:a("set.storage.thumbs"),bytes:t.thumbs,count:e?.thumbs,unit:"files"},{label:a("set.storage.trash"),bytes:t.trash,count:e?.trash,unit:"pictures"}]}async copyPath(t){try{await navigator.clipboard.writeText(t),this.store.value.toast(a("set.storage.copied"))}catch{this.store.value.toast(a("set.storage.copyFailed"),{tone:"red"})}}downloadZip(t){const e=document.createElement("a");e.href=t,e.rel="noopener",e.click()}renderStorage(){const{system:t,isAdmin:e,albums:r}=this.store.value.state,i=t?.storage;if(!i)return p;const s=this.storageParts(),n=this.storeScrub.active,o=De(s,n,i.total);return l`<section>
      <h2>${a("set.storage.title")} <af-help topic="help.library.disk" about=${a("set.storage.title")}></af-help></h2>
      <div class="group">
        <div class="store">
          <div class="store-head"><b><af-rolling-number count-in .value=${i.total} .format=${U}></af-rolling-number></b><span>${a("set.storage.total")}</span></div>
          <div
            class="store-scrub"
            role="slider"
            tabindex="0"
            aria-label=${a("set.storage.split")}
            aria-orientation="vertical"
            aria-valuemin="0"
            aria-valuemax=${s.length-1}
            aria-valuenow=${n??0}
            aria-valuetext=${o||a("set.storage.split")}
            @keydown=${c=>this.storeScrub.key(c)}
            @focus=${c=>this.storeScrub.focus(c)}
            @blur=${()=>this.storeScrub.blur()}
            @pointerleave=${c=>this.storeScrub.leave(c)}
          >
            <ul class="store-legend ${n===null?"":"reading"}">
            ${s.map((c,d)=>l`<li class=${d===n?"on":""} @pointerenter=${u=>this.storeScrub.pointer(u,d)} @pointerdown=${u=>this.storeScrub.pointer(u,d)}>
                  <span>${c.label}</span><b>${U(c.bytes)}</b>
                </li>`)}
            </ul>
          </div>
          ${o?l`<p class="readout ${n===null?"":"on"}" aria-live="polite">${o}</p>`:p}
          <p class="store-backup">${a("set.storage.backup")} <af-help topic="help.library.backup"></af-help></p>
        </div>
        <div class="rowx">
          <span>${a("set.storage.free")}</span>
          <span class="free">${i.free<tt?l`<span class="swatch low"></span>`:p}<b>${U(i.free)}</b></span>
        </div>
        <div class="rowx pathrow">
          <span>${a("set.storage.path")}</span>
          <span class="path"
            ><code>${i.path}</code>${e?l`<af-icon-button icon="copy" size="sm" label=${a("set.storage.copy")} @click=${()=>void this.copyPath(i.path)}></af-icon-button>`:p}</span
          >
        </div>
        ${e&&t.zip_url&&r.length?l`<af-menu
              label=${a("set.storage.zip")}
              .items=${r.map(c=>({id:c.id,label:`${c.name} (${c.image_ids.length})`}))}
              @af-select=${c=>this.downloadZip(t.zip_urls?.[c.detail.id]??`${t.zip_url}/${encodeURIComponent(c.detail.id)}`)}
            >
              <af-list-item slot="trigger">${a("set.storage.zip")}<af-icon slot="trailing" name="download"></af-icon></af-list-item>
            </af-menu>`:p}
        <p class="store-backup"><af-help text topic="help.library.download">${a("set.storage.downloadHelp")}</af-help> <af-help text topic="help.library.mediaBrowser">${a("set.storage.mediaHelp")}</af-help></p>
      </div>
    </section>`}frameMini(t,e){const r=be(t.info);return l`<af-frame gen=${r.gen} size=${r.size} color=${r.color} orientation=${r.orientation} .scale=${ye(r,e,$e(this.store.value.state.frames))} src=${t.current_url??""} avg-color=${t.avg_color??""} .arrival=${we(this.store.value.lastDelivery(t.info.device_id),t.confirm_stats,Date.now())}></af-frame>`}seen(t){const e=Math.max(0,this.tick-t);return e<6e4?a("set.frames.seenNow"):a("set.frames.seen",{age:G(e)})}renderFrames(){const{frames:t}=this.store.value.state;return t.length?l`<section>
      <h2>${a("nav.frames")}</h2>
      <div class="group">
        ${t.map(e=>l`<af-list-item class="frame-row" @af-activate=${()=>W(this,"af-navigate",`${this.basePath}/frames/${e.info.device_id}`)}>
            <span slot="leading" class="mini">${this.frameMini(e,rt)}</span>
            ${e.info.name}
            ${ae(e)?l`<span slot="meta">${ae(e)}</span>`:p}
            ${e.status?l`<span slot="trailing" class="seen">${this.seen(Date.parse(e.status.observed_at))}</span>`:p}
            <af-icon slot="trailing" name="next"></af-icon>
          </af-list-item>`)}
      </div>
    </section>`:p}renderAbout(){const{isAdmin:t,system:e}=this.store.value.state,r=(s,n,o,c=true)=>l`<li><a href=${s} target=${c?"_blank":p} rel=${c?"noopener noreferrer":p}><af-icon name=${o}></af-icon><span>${n}</span></a></li>`,i=(s,n,o)=>l`<li><a href=${xe(s)} target="_blank" rel="noopener noreferrer" aria-label=${a("help.aria",{label:n})}><af-icon name=${o}></af-icon><span>${n}</span><af-icon name="external"></af-icon></a></li>`;return l`<section>
      <h2>${a("set.about.title")}</h2>
      ${e?.version?l`<p class="version">${a("set.about.versionLine",{version:e.version})}</p>`:p}
      <ul class="links">
        ${i("help.home",a("set.about.docs"),"info")}
        ${i("help.automation",a("set.about.automation"),"play")}
        ${i("help.automation.examples",a("set.about.examples"),"copy")}
        ${i("help.automation.coreUpload",a("set.about.coreUpload"),"send")}
        ${i("help.limits",a("set.about.limits"),"alert")}
        ${e?.issues_url?r(e.issues_url,a("set.about.issues"),"alert"):p}
        ${t?l`<li><af-list-item @af-activate=${()=>W(this,"af-navigate",`${this.basePath}/onboarding`)}><af-icon slot="leading" name="next"></af-icon>${a("nav.onboardingAgain")}</af-list-item></li>${r(L,a("set.about.options"),"settings",false)}${r(L,a("set.about.diagnostics"),"download",false)}${i("help.diagnostics",a("set.about.diagHelp"),"info")}${i("help.remove",a("set.about.remove"),"trash")}`:l`<li class="muted">${a("set.about.adminOnly")}</li>`}
      </ul>
    </section>`}render(){const t=this.store.value.state;if(this.toggleAttribute("narrow",this.size.value==="narrow"),t.status!=="ready")return l`<div class="col">
        <af-page-header heading=${a("nav.settings")}></af-page-header>
        <div class="grid">
          <div class="main">
            <af-skeleton style="--af-skeleton-h:var(--af-row-h)"></af-skeleton>
            <af-skeleton style="--af-skeleton-h:calc(var(--af-chart-h) * 3.5)"></af-skeleton>
          </div>
        </div>
      </div>`;const e=this.store.value.state.usage.share<=0;return l`<div class="col">
      <af-page-header heading=${a("nav.settings")}></af-page-header>
      <div class="grid">
        <div class="main">${this.renderConnection()} ${this.renderBudget()} ${e?this.renderFrames():p}</div>
        <div class="side">${this.renderStorage()} ${e?p:this.renderFrames()} ${this.renderAbout()}</div>
      </div>
    </div>`}};_.styles=[...Qe,...Ze];z([h({attribute:false})],_.prototype,"route",2);z([h()],_.prototype,"basePath",2);z([E()],_.prototype,"tick",2);_=z([j("af-view-settings")],_);export{_ as AfViewSettings,tt as STORAGE_WARN_FREE_BYTES,ae as frameFacts};
