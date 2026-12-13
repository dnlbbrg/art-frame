import{b as h,i as y,n as o,r as d,A as u,c as b,o as l,f as c,t as m,j as $}from"./main-CL3v-DH4.js";import"./logic-DYrzdz6H.js";var v=Object.defineProperty,g=Object.getOwnPropertyDescriptor,e=(i,r,n,s)=>{for(var a=s>1?void 0:s?g(r,n):r,p=i.length-1,f;p>=0;p--)(f=i[p])&&(a=(s?f(r,n,a):f(a))||a);return s&&a&&v(r,n,a),a};let t=class extends u{constructor(){super(...arguments),this.open=false,this.heading="",this.text="",this.confirmLabel="",this.typed="",this.busy=false,this.entry=""}ready(){return!this.typed||this.entry.trim()===this.typed}render(){return c`<af-dialog heading=${this.heading} ?open=${this.open} @af-close=${()=>l(this,"af-cancel")}>
      <p>${this.text}</p>
      <slot></slot>
      ${this.typed?c`<af-field label=${this.typed} .value=${this.entry} @af-input=${i=>this.entry=i.detail}></af-field>`:b}
      <af-button slot="footer" variant="quiet" @click=${()=>l(this,"af-cancel")} autofocus>${m("action.cancel")}</af-button>
      <af-button
        slot="footer"
        variant="destructive"
        ?disabled=${!this.ready()}
        ?loading=${this.busy}
        @click=${()=>this.ready()&&l(this,"af-confirm")}
        >${this.confirmLabel}</af-button
      >
    </af-dialog>`}};t.styles=[h,y`p{margin: 0;color: var(--af-text-2);text-wrap: pretty;}af-field{margin-top: var(--af-space-4);}`];e([o({type:Boolean})],t.prototype,"open",2);e([o()],t.prototype,"heading",2);e([o()],t.prototype,"text",2);e([o({attribute:"confirm-label"})],t.prototype,"confirmLabel",2);e([o()],t.prototype,"typed",2);e([o({type:Boolean})],t.prototype,"busy",2);e([d()],t.prototype,"entry",2);t=e([$("af-confirm")],t);
