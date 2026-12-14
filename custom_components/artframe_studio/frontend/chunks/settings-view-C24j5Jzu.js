import{B as M,Bt as D,Dt as nt,Et as u,Gt as p,Ht as T,Lt as ot,Mt as a,St as lt,Tt as j,Ut as g,W as U,Xt as S,Y as B,at as P,dt as ct,g as dt,nt as pt,ot as z,qt as i,st as ut,tt as C,wt as I,y as f,z as F}from"./roving-CDtp-KsG.js";import{n as ht}from"./delivery-DySirKqh.js";import{Dt as ft,Tt as vt,f as mt,gt,jt as bt,m as yt,u as Z}from"./directive-helpers-B92KDYRy.js";import"./af-empty-CzqqFNiM.js";import"./af-frame-D94uLWGz.js";import"./logic-DeYFT3ox.js";import"./af-page-header-DI98HNxX.js";import"./af-rolling-number-DzWPjZIz.js";import"./af-skeleton-C9kvE_cY.js";import{n as wt}from"./nav-D059oPIz.js";import{i as $t}from"./forecast-Cl-xjohK.js";import{m as q}from"./logic-BLB5z4q-.js";import{a as xt,c as Q,d as kt,f as St,i as _t,l as J,n as Rt,o as At,r as _,s as Tt,t as H,u as Et}from"./budget-meter-PiFNKY7_.js";import{c as Mt,l as Ct}from"./describe-BCnS87vj.js";import{d as Ft,l as N,n as O,o as Dt,s as Pt,v as zt,x as Lt}from"./strings-CJejf8Mk.js";var tt=1e4,et=1e3,at=9500,Nt=100,Ot=500,qt=450,Ut=2e3;function G(v){const t=Number(v);return v.trim()!==""&&Number.isInteger(t)&&t%Nt===0&&t>=1e3&&t<=9500?t:null}function V(){return a("set.budget.shareRange",{min:u(et),max:u(at),limit:u(tt)})}var k=class extends P{constructor(...t){super(...t),this.share=0,this.admin=false,this.draft=null,this.status="idle",this.message="",this.store=new Z(this),this.timer=0,this.statusTimer=0,this.saving=false}static{this.styles=[z,S`:host{display: flex;flex-direction: column;align-items: flex-start;gap: var(--af-space-3);}p{margin: 0;font: var(--af-type-meta);color: var(--af-text-2);text-wrap: pretty;}.line{margin-top: calc(-1 * var(--af-space-2));color: var(--af-text-3);}.line.saved{color: var(--af-success-text);}.line.error{color: var(--af-danger-text);}`]}disconnectedCallback(){super.disconnectedCallback(),this.timer&&this.commit(),window.clearTimeout(this.statusTimer)}onInput(t){this.draft=t,window.clearTimeout(this.timer),this.timer=0,G(t)!==null&&(this.status==="error"&&(this.status="idle"),this.timer=window.setTimeout(()=>{this.commit()},qt))}async commit(){window.clearTimeout(this.timer),this.timer=0;const t=this.draft;if(t===null||this.saving)return;const e=G(t);if(e===null){this.show("error",V());return}if(e===this.share){this.draft=null;return}this.saving=true;try{await this.store.value.actions.setShare(e),this.draft===t&&(this.draft=null),this.show("saved",a("set.budget.shareSaved"))}catch(r){this.show("error",r instanceof yt&&r.code==="invalid_format"?V():a("set.budget.shareFailed",{reason:mt(r)}))}finally{this.saving=false}}show(t,e){this.status=t,this.message=e,window.clearTimeout(this.statusTimer),t==="saved"&&(this.statusTimer=window.setTimeout(()=>this.status="idle",Ut))}render(){const t=i`<p>${a("set.budget.account",{share:u(this.share),limit:u(tt)})}</p>`;return this.admin?i`${t}
      <af-field
        variant="value"
        type="number"
        stepper
        chars="5"
        label=${a("set.budget.shareLabel")}
        unit=${a("set.budget.shareUnit")}
        .min=${et}
        .max=${at}
        .step=${Ot}
        .value=${this.draft??String(this.share)}
        ?error=${this.status==="error"}
        @af-input=${e=>this.onInput(e.detail)}
        @af-commit=${()=>{this.commit()}}
        @focusout=${()=>{this.commit()}}
      ></af-field>
      <p class="line ${this.status}" role="status" aria-live="polite">${this.status==="idle"?a("set.budget.shareElsewhere"):this.message}</p>`:t}};f([g({type:Number})],k.prototype,"share",void 0);f([g({type:Boolean})],k.prototype,"admin",void 0);f([T()],k.prototype,"draft",void 0);f([T()],k.prototype,"status",void 0);f([T()],k.prototype,"message",void 0);k=f([D("af-budget-share")],k);var rt=S`:host{--kind: var(--af-chart-status);}:host([kind="confirm"]){--kind: var(--af-chart-confirm);}:host([kind="command"]){--kind: var(--af-chart-command);}`,X=S`.readout{margin: 0 0 var(--af-space-2);min-height: 1lh;font: var(--af-type-meta);color: var(--af-text-2);font-variant-numeric: tabular-nums;text-wrap: pretty;}.readout.on{color: var(--af-text);}@container (width < 480px){.readout{min-height: 2lh;}}[role="slider"]{touch-action: pan-y;cursor: crosshair;}`,Bt=[z,rt,X,S`:host{display: block;--curve-h: var(--af-chart-h);}.wrap{container-type: inline-size;}.plot{position: relative;height: var(--curve-h);margin-top: var(--af-space-5);border-bottom: var(--af-border);}@container (width < 480px){.plot{height: calc(var(--af-chart-h) - var(--af-space-8));}}.scale{position: absolute;left: 0;right: 0;top: 0;border-top: var(--af-line-w) dashed var(--af-line-strong);}.scale.mid{top: 50%;border-top-style: dotted;border-top-color: var(--af-line);}.scale span.off{visibility: hidden;}.scale span{position: absolute;right: 0;bottom: var(--af-space-0);font: var(--af-type-tick);color: var(--af-text-3);background: var(--af-surface-raised);padding-left: var(--af-space-1);font-variant-numeric: tabular-nums;}.cols{position: absolute;inset: 0;display: grid;grid-template-columns: repeat(24, 1fr);gap: var(--af-space-0);align-items: end;}.col{position: relative;height: 100%;display: flex;align-items: flex-end;}.col i{display: block;width: 100%;min-height: var(--af-line-w);background: var(--kind);transform-origin: bottom;transition: opacity var(--af-dur-fast) var(--af-ease-std);}.col.now i{box-shadow: inset 0 var(--af-rule-w) var(--af-text);}.col.later i{min-height: 0;height: var(--af-line-w);background: var(--af-line-strong);}.wait .col i{transform: scaleY(0);}.reading .col:not(.on) i{opacity: var(--af-chart-dim);}.cross{position: absolute;top: 0;bottom: 0;width: 0;border-left: var(--af-line-w) solid var(--af-text-2);pointer-events: none;}.flag{position: absolute;transform: translate(-50%, calc(-1 * var(--af-space-1)));padding: 0 var(--af-space-1);border-radius: var(--af-radius-xs);background: var(--af-surface-inverse);color: var(--af-text-on-inverse);font: var(--af-type-caption);font-weight: var(--af-weight-strong);font-variant-numeric: tabular-nums;white-space: nowrap;pointer-events: none;translate: 0 -100%;}.flag.start{transform: translate(0, calc(-1 * var(--af-space-1)));}.flag.end{transform: translate(-100%, calc(-1 * var(--af-space-1)));}.nowclip{position: absolute;inset: 0;overflow: hidden;pointer-events: none;}.nowline{position: absolute;inset: 0;pointer-events: none;transition: transform var(--af-dur-slow) var(--af-ease-out);}.nowline::before{content: "";position: absolute;top: 0;bottom: 0;left: 0;border-left: var(--af-line-w) dashed var(--af-text);}.axis{position: relative;height: var(--af-space-4);font: var(--af-type-tick);color: var(--af-text-3);font-variant-numeric: tabular-nums;}.axis span{position: absolute;top: var(--af-space-0);transform: translateX(-50%);}.axis span:first-child{transform: none;}.axis span:last-child{transform: translateX(-100%);}@media (prefers-reduced-motion: reduce){.wait .col i{transform: none;}.col i, .nowline{transition: none;}}`],Xt=[z,rt,X,S`:host{display: block;}.wrap{container-type: inline-size;}.days{display: grid;grid-auto-flow: column;grid-auto-columns: minmax(0, 1fr);gap: var(--af-space-2);}.d{display: flex;flex-direction: column;gap: var(--af-space-1);min-width: 0;font: var(--af-type-meta);color: var(--af-text-2);font-variant-numeric: tabular-nums;transition: opacity var(--af-dur-fast) var(--af-ease-std);}.d.today{color: var(--af-text);font-weight: var(--af-weight-strong);}.reading .d:not(.on){opacity: var(--af-chart-dim);}.d.on{color: var(--af-text);}.bar{height: var(--af-mark);background: var(--af-line);overflow: hidden;}.bar i{display: block;height: 100%;background: var(--kind);transform-origin: left;transition: transform var(--af-dur-slow) var(--af-ease-out);}.wait .bar i{transform: scaleX(0) !important;transition: none;}.today .bar i{background: var(--af-text);}.d.tight .bar i{background: var(--af-warning);}.d.over .bar i{background: var(--af-danger);}.n{white-space: nowrap;font: var(--af-type-tick);}.today .n{color: var(--af-text);}.d.tight .n{color: var(--af-warning-text);}.d.over .n{color: var(--af-danger-text);}@media (prefers-reduced-motion: reduce){.bar i, .d{transition: none;}.wait .bar i{transform: none;}}`];function W(v){const t=Math.max(0,...v);if(t<=0)return 0;const e=10**Math.floor(Math.log10(t));return([1,2,2.5,5,10].find(r=>r*e>=t)??10)*e}var E=24,jt=2;function It(v,t){if(v<=0)return 0;const e=(t+jt)/E;return e<=0?E:Math.min(E,Math.ceil(v/e))}function Ht(v,t,e,r){if(e<=0)return false;const n=E-r;return!v.some((s,l)=>l>=n&&l<=t&&s/e>=.5)}var $=class extends P{constructor(...t){super(...t),this.hourly=[],this.kind="status",this.share=5e3,this.hour=0,this.minute=0,this.midCovered=3,this.scrub=new _(this,()=>this.hourly.length===24?24:0,()=>this.hour),this.sight=new U(this,()=>this.hourly.length===24,()=>this.renderRoot.querySelector(".plot"),()=>this.enter()),this.drawn=[],this.resize=new ResizeObserver(()=>this.measureMid())}static{this.styles=Bt}connectedCallback(){super.connectedCallback(),this.hasUpdated&&this.updateComplete.then(()=>this.observe())}disconnectedCallback(){super.disconnectedCallback(),this.resize.disconnect()}enter(){this.renderRoot.querySelectorAll(".col:not(.later) i").forEach((t,e)=>{C(t,[{transform:"scaleY(0)"},{transform:"none"}],{duration:F.slow,easing:M.out,delay:e*B.chart,fill:"backwards"})})}updated(t){this.observe();const e=this.heights();this.sight.entered&&!pt()&&(t.has("hourly")||t.has("hour"))&&this.drawn.length===24&&this.renderRoot.querySelectorAll(".col i").forEach((r,n)=>{const s=this.drawn[n]??0,l=e[n]??0;l<=0||Math.abs(s-l)<.001||C(r,[{transform:`scaleY(${s/l})`},{transform:"none"}],{duration:F.slow,easing:M.out})}),this.drawn=e}heights(){if(this.hourly.length!==24)return[];const t=W(this.hourly.slice(0,this.hour+1));return this.hourly.map((e,r)=>r<=this.hour&&t>0?e/t:0)}observe(){for(const t of this.renderRoot.querySelectorAll(".plot, .scale.mid span"))this.resize.observe(t)}measureMid(){const t=this.renderRoot.querySelector(".plot"),e=this.renderRoot.querySelector(".scale.mid span"),r=t?.getBoundingClientRect().width??0;if(!e||r<=0)return;const n=It(e.getBoundingClientRect().width,r);n!==this.midCovered&&(this.midCovered=n)}at(t){const e=t.currentTarget.getBoundingClientRect();return Q(t.clientX-e.left,e.width,24)}render(){if(this.hourly.length!==24)return p;const t=this.hourly.slice(0,this.hour+1),e=W(t),r=t.reduce((c,h)=>c+h,0),n=this.scrub.active,s=n===null?null:At(this.hourly,n,this.hour),l=Tt(this.hourly,n,this.hour,this.share),d=c=>(c+.5)/24*100,o=c=>e>0?c/e*100:0;return i`<div class="wrap">
      <p class="readout ${n===null?"":"on"}" aria-live="polite">${l}</p>
      <div
        class="plot"
        role="slider"
        tabindex="0"
        aria-label=${a("set.curve.aria",{used:u(r),share:u(this.share)})}
        aria-valuemin="0"
        aria-valuemax="23"
        aria-valuenow=${n??this.hour}
        aria-valuetext=${l||a("set.curve.aria",{used:u(r),share:u(this.share)})}
        @pointermove=${c=>this.scrub.pointer(c,this.at(c))}
        @pointerdown=${c=>this.scrub.pointer(c,this.at(c))}
        @pointerleave=${c=>this.scrub.leave(c)}
        @keydown=${c=>this.scrub.key(c)}
        @focus=${c=>this.scrub.focus(c)}
        @blur=${()=>this.scrub.blur()}
      >
        ${r>0?i`<div class="scale"><span>${a("set.curve.scale",{n:u(e)})}</span></div>
              <div class="scale mid"><span class=${Ht(this.hourly,this.hour,e,this.midCovered)?"":"off"}>${u(e/2)}</span></div>`:p}
        <div class="cols ${n===null?"":"reading"} ${this.sight.waiting?"wait":""}">
          ${this.hourly.map((c,h)=>i`<div class="col ${h===this.hour?"now":h>this.hour?"later":""} ${h===n?"on":""}">
                ${r===0?p:h<=this.hour?i`<i style="height:${o(c)}%"></i>`:i`<i></i>`}
              </div>`)}
        </div>
        <div class="nowclip" aria-hidden="true"><div class="nowline" style="transform:translateX(${(this.hour+Math.min(59,Math.max(0,this.minute))/60)/24*100}%)"></div></div>
        ${s?i`<div class="cross" aria-hidden="true" style="left:${d(s.hour)}%"></div>
              ${s.state==="later"?p:i`<span class="flag ${s.hour<2?"start":s.hour>21?"end":""}" aria-hidden="true" style="left:${d(s.hour)}%;top:${100-Math.min(100,o(s.calls))}%"
                    >${u(s.calls)}</span
                  >`}`:p}
      </div>
      <div class="axis" aria-hidden="true">${[0,6,12,18,24].map(c=>i`<span style="left:${c/24*100}%">${String(c).padStart(2,"0")}</span>`)}</div>
    </div>`}};f([g({attribute:false})],$.prototype,"hourly",void 0);f([g({reflect:true})],$.prototype,"kind",void 0);f([g({type:Number})],$.prototype,"share",void 0);f([g({type:Number})],$.prototype,"hour",void 0);f([g({type:Number})],$.prototype,"minute",void 0);f([T()],$.prototype,"midCovered",void 0);$=f([D("af-day-curve")],$);var R=class extends P{constructor(...t){super(...t),this.history=[],this.kind="status",this.today="",this.scrub=new _(this,()=>this.history.length,()=>this.history.length-1),this.sight=new U(this,()=>this.history.length>0,()=>this.renderRoot.querySelector(".days"),()=>this.enter())}static{this.styles=Xt}enter(){this.renderRoot.querySelectorAll(".bar i").forEach((t,e)=>{C(t,[{transform:"scaleX(0)"},{transform:t.style.transform||"none"}],{duration:F.slow,easing:M.out,delay:e*B.list,fill:"backwards"})})}at(t){const e=t.currentTarget.getBoundingClientRect();return Q(t.clientX-e.left,e.width,this.history.length)}render(){if(this.history.length===0)return p;const t=new Intl.DateTimeFormat(lt(),{weekday:"short"}),e=this.today||J(new Date),r=this.scrub.active,n=St(this.history,r);return i`<div class="wrap">
      <p class="readout ${r===null?"":"on"}" aria-live="polite">${n}</p>
      <div
        class="days ${r===null?"":"reading"} ${this.sight.waiting?"wait":""}"
        role="slider"
        tabindex="0"
        aria-label=${a("set.week.title")}
        aria-valuemin="0"
        aria-valuemax=${this.history.length-1}
        aria-valuenow=${r??this.history.length-1}
        aria-valuetext=${n}
        @pointermove=${s=>this.scrub.pointer(s,this.at(s))}
        @pointerdown=${s=>this.scrub.pointer(s,this.at(s))}
        @pointerleave=${s=>this.scrub.leave(s)}
        @keydown=${s=>this.scrub.key(s)}
        @focus=${s=>this.scrub.focus(s)}
        @blur=${()=>this.scrub.blur()}
      >
        ${this.history.map((s,l)=>{const d=s.share>0?s.used/s.share:0,o=d>=1?"over":d>=.85?"tight":"",c=t.format(new Date(`${s.day}T12:00:00`)).replace(".","");return i`<div class="d ${s.day===e?"today":""} ${o} ${l===r?"on":""}">
            <span>${c}</span>
            <span class="bar"><i style="transform:scaleX(${Math.min(1,d)})"></i></span>
            <span class="n">${u(s.used)}</span>
          </div>`})}
      </div>
    </div>`}};f([g({attribute:false})],R.prototype,"history",void 0);f([g({reflect:true})],R.prototype,"kind",void 0);f([g()],R.prototype,"today",void 0);R=f([D("af-week-strip")],R);var Gt=[z,ct,X,S`:host{display: block;}.col{container-type: inline-size;}.grid{display: grid;grid-template-columns: minmax(0, 1fr);row-gap: var(--af-space-12);}@container (width >= 1000px){.grid{grid-template-columns: minmax(0, 2fr) minmax(var(--af-ticket-w), 1fr);column-gap: var(--af-space-12);align-items: start;}}.main, .side{display: flex;flex-direction: column;gap: var(--af-space-12);min-width: 0;}:host([narrow]) af-page-header{margin-bottom: 0;}:host([narrow]) .grid, :host([narrow]) .main, :host([narrow]) .side{row-gap: var(--af-space-8);}.main{gap: var(--af-space-6);}section{min-width: 0;}h2{margin: 0 0 var(--af-info-head-gap);font: var(--af-type-section);}.group{background: var(--af-surface-raised);border: var(--af-border);border-radius: var(--af-radius-md);}:host([narrow]) .group, :host([narrow]) .instrument{border-left: 0;border-right: 0;border-radius: 0;margin: 0 calc(-1 * var(--af-gutter));background: transparent;}:host([narrow]) .main > section:first-child .group{margin-top: calc(-1 * var(--af-page-top));border-top: 0;}.rowx{display: flex;align-items: center;justify-content: space-between;gap: var(--af-space-4);min-height: var(--af-row-h);padding: var(--af-space-2) var(--af-space-4);border-bottom: var(--af-border);text-decoration: none;color: inherit;font: var(--af-type-ui);transition: var(--af-state-transition);}.rowx:last-child{border-bottom: 0;}.rowx .l{display: flex;align-items: center;gap: var(--af-space-3);min-width: 0;}.fact{display: flex;justify-content: space-between;gap: var(--af-space-4);padding: var(--af-space-2) 0;font: var(--af-type-ui);}.rowx .r, .fact .r{flex: none;color: var(--af-text-2);font: var(--af-type-meta);text-align: right;}.rowx .r.warn, .fact .r.warn{color: var(--af-warning-text);}.rowx small{display: block;font: var(--af-type-meta);color: var(--af-text-2);}.rowx b{font: var(--af-type-ui);display: block;white-space: nowrap;overflow: hidden;text-overflow: ellipsis;}.instrument{container-type: inline-size;padding: var(--af-space-6);background: var(--af-surface-raised);border: var(--af-border);border-radius: var(--af-radius-md);}:host([narrow]) .instrument{padding: var(--af-space-4);}.hero{display: flex;flex-wrap: nowrap;align-items: baseline;justify-content: space-between;gap: var(--af-space-4);margin-bottom: var(--af-space-3);}.big{display: flex;align-items: baseline;gap: var(--af-space-2);min-width: 0;font: var(--af-type-title);}.big af-rolling-number[level="tight"]{--af-roll-color: var(--af-warning-text);}.big af-rolling-number[level="over"]{--af-roll-color: var(--af-danger-text);}.big span{font-weight: var(--af-weight-regular);}.countdown{flex: none;font: var(--af-type-meta);color: var(--af-text-2);font-variant-numeric: tabular-nums;text-align: right;white-space: nowrap;}.countdown b{white-space: nowrap;color: var(--af-text);font-weight: var(--af-weight-strong);}@container (width < 600px){.hero{flex-direction: column;gap: var(--af-space-1);}.big{flex-wrap: wrap;column-gap: var(--af-space-2);}.countdown{text-align: left;white-space: normal;}}.calm{margin: 0 0 var(--af-space-2);font: var(--af-type-meta);color: var(--af-text-2);}.apart-calls{margin-top: var(--af-space-2);}.register{display: grid;grid-template-columns: minmax(0, 1fr);column-gap: var(--af-space-8);margin: var(--af-space-4) 0 0;padding: 0;list-style: none;}@container (width >= 600px){.register{grid-template-columns: repeat(2, minmax(0, 1fr));}}.register li{display: grid;grid-template-columns: var(--af-mark) minmax(0, 1fr) auto;align-items: baseline;gap: var(--af-space-2);padding: var(--af-space-2) 0;border-top: var(--af-border);font: var(--af-type-ui);}.register li .swatch{align-self: start;margin-top: calc((1lh - var(--af-mark)) / 2);}.register li .swatch.reserve{background: var(--af-chart-reserve);box-shadow: inset var(--af-rule-w) 0 var(--af-chart-command), inset 0 0 0 var(--af-line-w) var(--af-chart-command);}.register li .swatch.own{visibility: hidden;}.register li .lab{display: flex;flex-direction: column;min-width: 0;}.register li .lab > span{display: flex;align-items: center;}.register li .lab af-help{margin-inline-start: var(--af-space-1);}.register li small{min-width: 0;font: var(--af-type-meta);color: var(--af-text-3);text-wrap: pretty;}.register li b{font-weight: var(--af-weight-strong);font-variant-numeric: tabular-nums;text-align: right;}`],Vt=[S`.register li{transition: opacity var(--af-dur-fast) var(--af-ease-std);}.register.reading li:not(.on){opacity: var(--af-chart-dim);}.register li.apart{color: var(--af-text-2);}.block{margin-top: var(--af-space-6);padding-top: var(--af-space-4);border-top: var(--af-border);}.block h3{margin: 0 0 var(--af-space-3);font: var(--af-type-sub);}.takt p{margin: 0 0 var(--af-space-2);font: var(--af-type-ui);}.tiers{display: flex;flex-wrap: wrap;gap: var(--af-space-1) var(--af-space-4);font: var(--af-type-meta);color: var(--af-text-3);}.tiers .on{color: var(--af-text);font-weight: var(--af-weight-strong);}.pf{display: grid;grid-template-columns: var(--af-icon-lg) minmax(0, var(--af-frame-mini)) minmax(0, 1fr) var(--af-thumb-md);align-items: center;gap: var(--af-space-3);padding-block: var(--af-space-2);min-height: var(--af-thumb-sm);font: var(--af-type-ui);}.pf .name{white-space: nowrap;overflow: hidden;text-overflow: ellipsis;}.pf .bar{height: var(--af-space-1);background: var(--af-line);overflow: hidden;}.pf .bar i{display: block;height: 100%;background: var(--kind);transform-origin: left center;transition: transform var(--af-dur-slow) var(--af-ease-out);}.pf .n{text-align: right;font: var(--af-type-meta);color: var(--af-text-2);font-variant-numeric: tabular-nums;}.pfs .pf{transition: opacity var(--af-dur-fast) var(--af-ease-std);}.pfs.reading .pf:not(.on){opacity: var(--af-chart-dim);}.pfs.wait .bar i{transform: scaleX(0) !important;transition: none;}.store{padding: var(--af-space-4);border-bottom: var(--af-border);}.store-head{display: flex;align-items: baseline;gap: var(--af-space-2);margin-bottom: var(--af-space-3);}.store-head b{font: var(--af-type-figure);font-variant-numeric: tabular-nums;letter-spacing: var(--af-track-figure);}.store-head span{font: var(--af-type-meta);color: var(--af-text-2);}.store-backup{margin: var(--af-space-3) 0 0;font: var(--af-type-meta);color: var(--af-text-2);}.group > .store-backup{margin: 0;padding: var(--af-space-3) var(--af-space-4) var(--af-space-4);}.store-links{display: flex;flex-direction: column;align-items: flex-start;gap: var(--af-text-action-gap);padding: var(--af-space-3) var(--af-space-4) var(--af-space-4);font: var(--af-type-meta);}.store-links > *{display: inline-flex;align-items: center;min-height: var(--af-target-min);}.free{display: inline-flex;align-items: center;gap: var(--af-space-2);font-variant-numeric: tabular-nums;}.swatch.low{--swatch: var(--af-warning);}.store-legend{display: grid;margin: 0;padding: 0;list-style: none;font: var(--af-type-ui);color: var(--af-text-2);}.store-legend li{display: flex;align-items: baseline;justify-content: space-between;gap: var(--af-space-4);padding: var(--af-space-1) 0;}.store-legend b{color: var(--af-text);font-weight: var(--af-weight-strong);font-variant-numeric: tabular-nums;}.store-legend li{transition: opacity var(--af-dur-fast) var(--af-ease-std);}.store-legend.reading li:not(.on){opacity: var(--af-chart-dim);}.meter-read{margin: var(--af-space-3) 0 0;}.store .readout{margin: var(--af-space-2) 0 0;}.seen{font: var(--af-type-meta);color: var(--af-text-2);white-space: nowrap;font-variant-numeric: tabular-nums;}:host([narrow]) .seen{display: none;}.rowx.pathrow{flex-wrap: wrap;row-gap: 0;}.path{display: flex;align-items: center;gap: var(--af-space-2);min-width: 0;margin-left: auto;}.path > af-icon-button:last-child{margin-inline-end: calc((var(--af-icon-size) - var(--af-control-h-sm)) / 2);}.path code{min-width: 0;font: var(--af-type-meta);color: var(--af-text-2);overflow-wrap: anywhere;}af-menu{display: block;}.group > af-list-item + af-list-item{border-top: var(--af-border);}.mini{display: grid;place-items: center start;width: var(--af-thumb-sm);}.version{margin: calc(-1 * var(--af-space-2)) 0 var(--af-space-3);font: var(--af-type-meta);color: var(--af-text-2);font-variant-numeric: tabular-nums;}.links{margin: 0;padding: 0;list-style: none;}.links a, .links af-list-item{margin: 0 calc(-1 * var(--af-space-4));}.links a{display: flex;align-items: center;gap: var(--af-space-3);min-height: var(--af-row-h);padding: var(--af-row-pad-y) var(--af-space-4);color: var(--af-text);font: var(--af-type-ui);text-decoration: none;transition: var(--af-state-transition);}@media (hover: hover){.links a:hover{background: var(--af-layer-hover);}}.links a:active{background: var(--af-layer-pressed);}.links a af-icon{color: var(--af-text-2);}.links a span{flex: 1;}.links .muted{min-height: var(--af-target-min);display: flex;align-items: center;font: var(--af-type-meta);color: var(--af-text-2);}@media (prefers-reduced-motion: reduce){.pf .bar i, .pfs .pf, .register li, .store-legend li{transition: none;}.pfs.wait .bar i{transform: none;}}`],fe=5e9,Y=[{id:"active",minutes:5},{id:"calm",minutes:15},{id:"tight",minutes:30}];function K(v){const t=q(v.info,"online_status")?v.status?.online:null,e=q(v.info,"battery")?v.status?.battery:null;return[v.info.generation?a("set.frames.gen",{n:v.info.generation}):"",t===true?a("frame.online"):t===false?a("frame.offline"):"",typeof e=="number"&&t!==false?a("frame.battery",{percent:nt(e)}):""].filter(Boolean).join(", ")}var Wt=24,Yt=40,A=class extends P{constructor(...t){super(...t),this.basePath="",this.store=new Z(this),this.size=new ot(this),this.tick=Date.now(),this.timer=0,this.activity=new gt(this,{activate:()=>{this.tick=this.clock(),this.timer=window.setInterval(()=>this.tick=this.clock(),3e4)},deactivate:()=>window.clearInterval(this.timer)}),this.pfScrub=new _(this,()=>this.perFrame().rows.length,()=>0,()=>[this.renderRoot.querySelector(".pfs")]),this.storeScrub=new _(this,()=>this.storageParts().length,()=>0,()=>[this.renderRoot.querySelector(".store-scrub")]),this.regScrub=new _(this,()=>this.registerParts().length,()=>0,()=>[this.renderRoot.querySelector("af-budget-meter"),this.renderRoot.querySelector(".register")]),this.pfSight=new U(this,()=>this.store.value.state.status==="ready"&&this.perFrame().rows.length>0,()=>this.renderRoot.querySelector(".pfs"),()=>this.renderRoot.querySelectorAll(".pfs .bar i").forEach((e,r)=>{C(e,[{transform:"scaleX(0)"},{transform:e.style.transform||"none"}],{duration:F.slow,easing:M.out,delay:r*B.list,fill:"backwards"})}))}static{this.styles=[...Gt,...Vt]}clock(){try{return this.store.value.now()}catch{return Date.now()}}lastAnswer(){const t=this.store.value.state.frames.flatMap(e=>e.status?[Date.parse(e.status.observed_at)]:[]);return t.length?Math.max(...t):null}renderConnection(){const t=this.store.value.state,e=!t.connected,r=t.isAdmin&&t.appConnection==="needs_login",n=!e&&!r,s=e?a("set.conn.lostShort"):r?a("set.conn.appFailed"):a("set.conn.ok"),l=this.lastAnswer();return i`<section aria-label=${a("set.conn.title")}>
      ${e?i`<af-empty tier="section" headline=${l?a("set.conn.lost.text",{time:j(l)}):a("set.conn.lost.noTime")}></af-empty>`:p}
      <div class="group">
        <af-list-item expandable>
          <span slot="leading" class="swatch" style="--swatch:var(${n?"--af-success":"--af-warning"})"></span>
          <b>${s}</b>
          <span slot="trailing">${a("action.details")}</span>
          <div slot="detail">
            <div class="fact">
              <span>${a("set.conn.cloud")}</span>
              <span class="r">${e?a("set.conn.lostShort"):l?a("set.conn.lastAnswer",{age:I(Math.max(0,this.tick-l))}):a("set.conn.connected")}${e?i` <af-help topic="help.error.cannotConnect" about=${a("set.conn.cloud")}></af-help>`:p}</span>
            </div>
            ${this.renderReachable()}
            <div class="fact">
              <span>${a("set.conn.app")}</span>
              <span class="r ${r?"warn":""}">${r?i`${a("set.conn.signedOut")} <a href=${wt}>${a("banner.appAuthAction")}</a>`:a("set.conn.connected")}
                <af-help topic=${r?"help.error.appLoginExpired":t.isAdmin?"help.options.app":"help.setup.appAccount"} about=${a("set.conn.app")}></af-help
              ></span>
            </div>
          </div>
        </af-list-item>
      </div>
    </section>`}renderReachable(){const t=this.store.value.state.frames.filter(r=>q(r.info,"online_status")&&typeof r.status?.online=="boolean");if(!t.length)return p;const e=t.filter(r=>r.status?.online===true).length;return i`<div class="fact">
      <span>${a("set.conn.frames")}</span>
      <span class="r ${e<t.length?"warn":""}">${a("set.conn.framesOf",{n:u(e),total:u(t.length)})}</span>
    </div>`}perFrame(){const{usage:t,rotations:e,places:r,frames:n}=this.store.value.state;if(t.by_device){const d=t.by_device,o=n.map(c=>({f:c,calls:d[c.info.device_id]??0}));return{rows:o,total:Math.max(1,o.reduce((c,h)=>c+h.calls,0)),counted:true}}const s=e.filter(Ft).map(d=>({r:d,ids:Lt(d,r,e)})),l=n.map(d=>({f:d,calls:s.reduce((o,{r:c,ids:h})=>h.includes(d.info.device_id)?o+Pt(c,1):o,0)}));return{rows:l,total:Math.max(1,l.reduce((d,o)=>d+o.calls,0)),counted:false}}registerParts(){const{usage:t}=this.store.value.state;return[...t.by_kind?["used","confirm","command"]:["used"],"reserve",...t.app_calls!==void 0?[null]:[]]}onMeterRead(t){const e=t.detail===null?-1:this.registerParts().indexOf(t.detail);this.regScrub.set(e<0?null:e)}budgetReadout(t){const e=this.regScrub.active;if(e===null)return _t(t.used_today,t.share,t.reserve);const r=this.registerParts()[e],n=t.by_kind;if(r===void 0)return"";if(r===null)return a("set.read.app",{label:a("set.reg.appLabel"),n:u(t.app_calls??0),hint:a("set.reg.app")});const[s,l,d]={used:[n?"budget.seg.used":"set.budget.used",n?n.status:t.used_today,"set.reg.status"],confirm:["budget.seg.confirm",n?.confirm??0,"set.reg.confirm"],command:["budget.seg.command",n?.command??0,"set.reg.command"],reserve:["set.budget.reserve",t.reserve,"set.reg.reserve"]}[r]??["",0,""];return a("set.reg.tip",{label:a(s),n:u(l),hint:a(d)})}renderRegister(t){const e=t.by_kind,r=this.regScrub.active;let n=0;const s=(d,o,c,h,m="",x)=>{const w=n++;return i`<li
        class="${m} ${w===r?"on":""}"
        @pointerenter=${b=>this.regScrub.pointer(b,w)}
        @pointerdown=${b=>this.regScrub.pointer(b,w)}
        @pointerleave=${b=>this.regScrub.leave(b)}
      >
        ${d}<span class="lab"><span>${o}${x?i`<af-help topic=${x} about=${o}></af-help>`:p}</span>${c?i`<small>${c}</small>`:p}</span><b>${u(h)}</b>
      </li>`},l=d=>i`<span class="swatch ${d}" style="--swatch:var(${H[d]})"></span>`;return i`<ul class="register ${r===null?"":"reading"}" aria-label=${a("set.budget.legend")}>
      ${e?i`${s(l("status"),a("budget.seg.used"),a("set.reg.status"),e.status,"","help.budget.counts")}${s(l("confirm"),a("budget.seg.confirm"),a("set.reg.confirm"),e.confirm)}${s(l("command"),a("budget.seg.command"),a("set.reg.command"),e.command)}`:s(l("status"),a("set.budget.used"),"",t.used_today,"","help.budget.counts")}
      ${s(i`<span class="swatch reserve"></span>`,a("set.budget.reserve"),a("set.reg.reserveRow"),t.reserve,"apart","help.budget.share")}
      ${t.app_calls!==void 0?s(i`<span class="swatch own"></span>`,a("set.reg.appLabel"),a("set.reg.app"),t.app_calls,"apart"):p}
    </ul>`}renderBudget(){const t=this.store.value,{usage:e,isAdmin:r}=t.state;if(e.share<=0)return i`<section class="budget">
        <h2>${a("set.budget.title")}</h2>
        <af-inline-error headline=${a("set.budget.unavailable")} message=${a("set.budget.unavailable.text")} @af-retry=${()=>{t.retry()}}></af-inline-error>
      </section>`;const n=new Date(this.tick),s=t.usageFraction(),l=t.budgetExhausted(),d=l||Dt(e.used_today,e.share)==="over"?"over":s>=.85?"tight":"ok",o=$t(e.used_today,e.share,e.projected,n),c=o?o.over&&o.runOut?a("set.budget.runOut",{time:j(o.runOut)}):o.over?a("set.budget.overShare",{n:u(o.value)}):a("set.budget.projected",{n:u(o.value)}):"",h=l?null:zt(s),{rows:m,total:x,counted:w}=this.perFrame(),b=m.reduce((y,it)=>y+it.calls,0),st=Mt(n),L=Rt(e.by_kind);return i`<section class="budget">
      <h2>${a("set.budget.title")} <af-help topic="help.budget" about=${a("term.budget")}></af-help></h2>
      ${l?i`<af-empty tier="section" headline=${a("sched.exhausted.text",{left:Ct(n)})}>
            ${r?i`<af-button variant="quiet" icon="external" href=${O}>${a("sched.exhausted.action")}</af-button>`:p}
            <af-help slot="help" text topic="help.repair.budgetExhausted" about=${a("term.budgetExhausted")}></af-help>
          </af-empty>`:p}
      <div class="instrument">
        <div class="hero">
          <div class="big">
            <af-rolling-number count-in .value=${e.used_today} level=${d}></af-rolling-number>
            <span>${a("set.budget.of",{share:u(e.share),pct:Et(e.used_today,e.share)})}</span>
          </div>
          ${l?p:i`<div class="countdown">${a("set.budget.newDayLead")} <b>${st}</b></div>`}
        </div>
        ${e.used_today===0?i`<p class="calm">${a("set.budget.none")}</p>`:p}
        <af-budget-meter
          scale
          .used=${e.used_today}
          .share=${e.share}
          .reserve=${e.reserve}
          .projected=${o?o.at:null}
          projection-label=${c}
          ?projection-over=${o?.over??false}
          .kinds=${e.by_kind??null}
          level=${d}
          .highlight=${this.regScrub.active===null?null:this.registerParts()[this.regScrub.active]??null}
          @af-read=${y=>this.onMeterRead(y)}
          @pointerdown=${y=>this.regScrub.pointer(y,null)}
          readout
        ></af-budget-meter>
        <p class="readout meter-read ${this.regScrub.active===null?"":"on"}" aria-live="polite">${this.budgetReadout(e)}</p>
        ${this.renderRegister(e)}
        ${e.hourly?.length===24?i`<div class="block">
              <h3>${a("set.curve.title")}</h3>
              <af-day-curve kind=${L} .hourly=${e.hourly} .share=${e.share} .hour=${n.getHours()} .minute=${n.getMinutes()}></af-day-curve>
            </div>`:p}
        ${e.history?.length?i`<div class="block">
              <h3>${a("set.week.title")}</h3>
              <af-week-strip kind=${L} .history=${e.history} .today=${J(n)}></af-week-strip>
            </div>`:p}
        ${m.length?this.renderPerFrame(m,x,w,b,L):p}
        <div class="takt block">
          <p>${a(l?"set.takt.now.exhausted":`set.takt.now.${h}`,{n:Y.find(y=>y.id===h)?.minutes??0})} <af-help topic="help.budget.polling"></af-help></p>
          <div class="tiers">${Y.map(y=>i`<span class=${y.id===h?"on":""}>${a(`set.takt.tier.${y.id}`,{n:y.minutes})}</span>`)}</div>
        </div>
        <div class="block">
          <af-budget-share .share=${e.share} ?admin=${r}></af-budget-share>
        </div>
      </div>
    </section>`}renderPerFrame(t,e,r,n,s){const l=this.frameUses(t),d=this.pfScrub.active,o=xt(l,d,r),c=a(r?"set.perFrame.today":"set.perFrame",{n:u(n)}),h=r?this.store.value.state.usage.used_today-n:0;return i`<div class="block" style="--kind:var(${H[s]})">
      <h3>${c} <af-help topic="help.budget.example"></af-help></h3>
      <p class="readout ${d===null?"":"on"}" aria-live="polite">${o}</p>
      <div
        class="pfs ${d===null?"":"reading"} ${this.pfSight.waiting?"wait":""}"
        role="slider"
        tabindex="0"
        aria-label=${c}
        aria-orientation="vertical"
        aria-valuemin="0"
        aria-valuemax=${t.length-1}
        aria-valuenow=${d??0}
        aria-valuetext=${o||c}
        @keydown=${m=>this.pfScrub.key(m)}
        @focus=${m=>this.pfScrub.focus(m)}
        @blur=${()=>this.pfScrub.blur()}
        @pointerleave=${m=>this.pfScrub.leave(m)}
      >
        ${t.map(({f:m,calls:x},w)=>i`<div
            class="pf ${w===d?"on":""}"
            @pointerenter=${b=>this.pfScrub.pointer(b,w)}
            @pointerdown=${b=>this.pfScrub.pointer(b,w)}
          >
            ${this.frameMini(m,Wt)}
            <span class="name">${m.info.name}</span>
            <span class="bar" aria-hidden="true"><i style="transform:scaleX(${Math.min(1,x/e)})"></i></span>
            <span class="n">${u(x)}</span>
          </div>`)}
      </div>
      ${h>0?i`<p class="calm apart-calls">${a("set.perFrame.apart",{n:u(h),total:u(n+h)})}</p>`:p}
    </div>`}frameUses(t){return t.map(({f:e,calls:r})=>({key:e.info.device_id,name:e.info.name,calls:r,last:e.status?Date.parse(e.status.observed_at):null}))}storageParts(){const t=this.store.value.state.system?.storage;if(!t)return[];const e=t.counts;return[{label:a("set.storage.originals"),bytes:t.originals,count:e?.originals,unit:"pictures"},{label:a("set.storage.variants"),bytes:t.variants,count:e?.variants,unit:"files"},{label:a("set.storage.thumbs"),bytes:t.thumbs,count:e?.thumbs,unit:"files"},{label:a("set.storage.trash"),bytes:t.trash,count:e?.trash,unit:"pictures"}]}async copyPath(t){try{await navigator.clipboard.writeText(t),this.store.value.toast(a("set.storage.copied"))}catch{this.store.value.toast(a("set.storage.copyFailed"),{tone:"red"})}}downloadZip(t){const e=document.createElement("a");e.href=t,e.rel="noopener",e.click()}renderStorage(){const{system:t,isAdmin:e,albums:r}=this.store.value.state,n=t?.storage;if(!n)return p;const s=this.storageParts(),l=this.storeScrub.active,d=kt(s,l,n.total);return i`<section>
      <h2>${a("set.storage.title")} <af-help topic="help.library.disk" about=${a("set.storage.title")}></af-help></h2>
      <div class="group">
        <div class="store">
          <div class="store-head"><b><af-rolling-number count-in .value=${n.total} .format=${N}></af-rolling-number></b><span>${a("set.storage.total")}</span></div>
          <div
            class="store-scrub"
            role="slider"
            tabindex="0"
            aria-label=${a("set.storage.split")}
            aria-orientation="vertical"
            aria-valuemin="0"
            aria-valuemax=${s.length-1}
            aria-valuenow=${l??0}
            aria-valuetext=${d||a("set.storage.split")}
            @keydown=${o=>this.storeScrub.key(o)}
            @focus=${o=>this.storeScrub.focus(o)}
            @blur=${()=>this.storeScrub.blur()}
            @pointerleave=${o=>this.storeScrub.leave(o)}
          >
            <ul class="store-legend ${l===null?"":"reading"}">
            ${s.map((o,c)=>i`<li class=${c===l?"on":""} @pointerenter=${h=>this.storeScrub.pointer(h,c)} @pointerdown=${h=>this.storeScrub.pointer(h,c)}>
                  <span>${o.label}</span><b>${N(o.bytes)}</b>
                </li>`)}
            </ul>
          </div>
          ${d?i`<p class="readout ${l===null?"":"on"}" aria-live="polite">${d}</p>`:p}
          <p class="store-backup">${a("set.storage.backup")} <af-help topic="help.library.backup"></af-help></p>
        </div>
        <div class="rowx">
          <span>${a("set.storage.free")}</span>
          <span class="free">${n.free<5e9?i`<span class="swatch low"></span>`:p}<b>${N(n.free)}</b></span>
        </div>
        <div class="rowx pathrow">
          <span>${a("set.storage.path")}</span>
          <span class="path"
            ><code>${n.path}</code>${e?i`<af-icon-button icon="copy" size="sm" label=${a("set.storage.copy")} @click=${()=>{this.copyPath(n.path)}}></af-icon-button>`:p}</span
          >
        </div>
        ${e&&t.zip_url&&r.length?i`<af-menu
              label=${a("set.storage.zip")}
              .items=${r.map(o=>({id:o.id,label:`${o.name} (${o.image_ids.length})`}))}
              @af-select=${o=>this.downloadZip(t.zip_urls?.[o.detail.id]??`${t.zip_url}/${encodeURIComponent(o.detail.id)}`)}
            >
              <af-list-item slot="trigger">${a("set.storage.zip")}<af-icon slot="trailing" name="download"></af-icon></af-list-item>
            </af-menu>`:p}
        <div class="store-links">
          <af-help text topic="help.library.download">${a("set.storage.downloadHelp")}</af-help>
          <af-help text topic="help.library.mediaBrowser">${a("set.storage.mediaHelp")}</af-help>
        </div>
      </div>
    </section>`}frameMini(t,e){const r=vt(t.info);return i`<af-frame gen=${r.gen} size=${r.size} color=${r.color} orientation=${r.orientation} .scale=${bt(r,e,ft(this.store.value.state.frames))} src=${t.current_url??""} avg-color=${t.avg_color??""} .arrival=${ht(this.store.value.lastDelivery(t.info.device_id),t.confirm_stats,Date.now())}></af-frame>`}seen(t){const e=Math.max(0,this.tick-t);return e<6e4?a("set.frames.seenNow"):a("set.frames.seen",{age:I(e)})}renderFrames(){const{frames:t}=this.store.value.state;return t.length?i`<section>
      <h2>${a("nav.frames")}</h2>
      <div class="group">
        ${t.map(e=>i`<af-list-item class="frame-row" @af-activate=${()=>ut(this,"af-navigate",`${this.basePath}/frames/${e.info.device_id}`)}>
            <span slot="leading" class="mini">${this.frameMini(e,Yt)}</span>
            ${e.info.name}
            ${K(e)?i`<span slot="meta">${K(e)}</span>`:p}
            ${e.status?i`<span slot="trailing" class="seen">${this.seen(Date.parse(e.status.observed_at))}</span>`:p}
            <af-icon slot="trailing" name="next"></af-icon>
          </af-list-item>`)}
      </div>
    </section>`:p}renderAbout(){const{isAdmin:t,system:e}=this.store.value.state,r=(s,l,d,o=true)=>i`<li><a href=${s} target=${o?"_blank":p} rel=${o?"noopener noreferrer":p}><af-icon name=${d}></af-icon><span>${l}</span></a></li>`,n=(s,l,d)=>i`<li><a href=${dt(s)} target="_blank" rel="noopener noreferrer" aria-label=${a("help.aria",{label:l})}><af-icon name=${d}></af-icon><span>${l}</span><af-icon name="external"></af-icon></a></li>`;return i`<section>
      <h2>${a("set.about.title")}</h2>
      ${e?.version?i`<p class="version">${a("set.about.versionLine",{version:e.version})}</p>`:p}
      <ul class="links">
        ${n("help.home",a("set.about.docs"),"info")}
        ${n("help.automation",a("set.about.automation"),"play")}
        ${n("help.automation.examples",a("set.about.examples"),"copy")}
        ${n("help.limits",a("set.about.limits"),"alert")}
        ${e?.issues_url?r(e.issues_url,a("set.about.issues"),"alert"):p}
        ${t?i`${r(O,a("set.about.options"),"settings",false)}${r(O,a("set.about.diagnostics"),"download",false)}`:i`<li class="muted">${a("set.about.adminOnly")}</li>`}
      </ul>
    </section>`}render(){const t=this.store.value.state;if(this.toggleAttribute("narrow",this.size.value==="narrow"),t.status!=="ready")return i`<div class="col">
        <af-page-header heading=${a("nav.settings")}></af-page-header>
        <div class="grid">
          <div class="main">
            <af-skeleton style="--af-skeleton-h:var(--af-row-h)"></af-skeleton>
            <af-skeleton style="--af-skeleton-h:calc(var(--af-chart-h) * 3.5)"></af-skeleton>
          </div>
        </div>
      </div>`;const e=this.store.value.state.usage.share<=0;return i`<div class="col">
      <af-page-header heading=${a("nav.settings")}></af-page-header>
      <div class="grid">
        <div class="main">${this.renderConnection()} ${this.renderBudget()} ${e?this.renderFrames():p}</div>
        <div class="side">${this.renderStorage()} ${e?p:this.renderFrames()} ${this.renderAbout()}</div>
      </div>
    </div>`}};f([g({attribute:false})],A.prototype,"route",void 0);f([g()],A.prototype,"basePath",void 0);f([T()],A.prototype,"tick",void 0);A=f([D("af-view-settings")],A);export{A as AfViewSettings,fe as STORAGE_WARN_FREE_BYTES,K as frameFacts};
