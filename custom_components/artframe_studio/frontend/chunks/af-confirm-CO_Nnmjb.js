import{Bt as r,Gt as n,Ht as f,Mt as p,Ut as a,Xt as l,at as d,it as h,ot as o,qt as s,v as e}from"./roving-BETdgNh6.js";import"./logic-9qQbvdrt.js";var t=class extends h{constructor(...i){super(...i),this.open=false,this.heading="",this.text="",this.confirmLabel="",this.typed="",this.busy=false,this.entry=""}static{this.styles=[d,l`p{margin: 0;color: var(--af-text-2);text-wrap: pretty;}af-field{margin-top: var(--af-space-4);}`]}ready(){return!this.typed||this.entry.trim()===this.typed}render(){return s`<af-dialog heading=${this.heading} ?open=${this.open} @af-close=${()=>o(this,"af-cancel")}>
      <p>${this.text}</p>
      <slot></slot>
      ${this.typed?s`<af-field label=${this.typed} .value=${this.entry} @af-input=${i=>this.entry=i.detail}></af-field>`:n}
      <af-button slot="footer" variant="quiet" @click=${()=>o(this,"af-cancel")} autofocus>${p("action.cancel")}</af-button>
      <af-button
        slot="footer"
        variant="destructive"
        ?disabled=${!this.ready()}
        ?loading=${this.busy}
        @click=${()=>this.ready()&&o(this,"af-confirm")}
        >${this.confirmLabel}</af-button
      >
    </af-dialog>`}};e([a({type:Boolean})],t.prototype,"open",void 0);e([a()],t.prototype,"heading",void 0);e([a()],t.prototype,"text",void 0);e([a({attribute:"confirm-label"})],t.prototype,"confirmLabel",void 0);e([a()],t.prototype,"typed",void 0);e([a({type:Boolean})],t.prototype,"busy",void 0);e([f()],t.prototype,"entry",void 0);t=e([r("af-confirm")],t);
