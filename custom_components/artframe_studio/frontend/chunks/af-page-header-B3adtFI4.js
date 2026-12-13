import{Bt as o,Gt as r,Lt as l,Ut as i,Xt as h,at as p,ot as f,qt as s,y as e}from"./roving-Dz82FIKs.js";var t=class extends p{constructor(...a){super(...a),this.heading="",this.fact="",this.problem=false,this.size=new l(this)}static{this.styles=[f,h`:host{display: flex;align-items: flex-end;justify-content: space-between;gap: var(--af-space-6);margin-bottom: var(--af-head-gap);}h1{margin: 0;font: var(--af-type-page);text-wrap: balance;}.fact{margin-top: var(--af-space-1);color: var(--af-text-2);font: var(--af-type-body);text-wrap: balance;}.actions{display: flex;flex: none;align-items: center;gap: var(--af-space-2);}.end{display: flex;flex: none;align-items: center;gap: var(--af-space-2);}::slotted(af-help){margin-inline-end: var(--af-help-hang);}::slotted(af-icon-button:last-child){margin-inline-end: var(--af-glyph-hang);}:host([narrow]){margin-bottom: var(--af-space-4);}:host([narrow]) h1{position: absolute;width: var(--af-line-w);height: var(--af-line-w);overflow: hidden;clip-path: inset(50%);white-space: nowrap;}`]}render(){const a=this.size.value==="narrow";this.toggleAttribute("narrow",a);const n=this.fact&&(!a||this.problem);return a&&!n?s`<h1>${this.heading}</h1>`:s`<div>
        <h1>${this.heading}</h1>
        ${n?s`<div class="fact">${this.fact}</div>`:r}
      </div>
      <div class="end">
        <div class="actions"><slot></slot></div>
        <slot name="help"></slot>
      </div>`}};e([i()],t.prototype,"heading",void 0);e([i()],t.prototype,"fact",void 0);e([i({type:Boolean})],t.prototype,"problem",void 0);t=e([o("af-page-header")],t);
