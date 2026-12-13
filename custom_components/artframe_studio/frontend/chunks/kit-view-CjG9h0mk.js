import{Jt as t,Kt as $,Nt as w,Ut as d,Vt as x,Wt as v,Zt as S,at as B,dt as R,ot as E,y as i}from"./roving-BO1GVkgY.js";import{Ct as L,Nt as F,St as _,Tt as Z,u as M}from"./directive-helpers-CbOPR315.js";import{r as D}from"./nav-D059oPIz.js";import"./af-disclosure-kx3xq63w.js";import"./logic-Bv5LsyLD.js";import"./af-confirm-g91JcTwE.js";import"./af-bottom-nav-BYQ2bfL7.js";import"./af-tool-group-BnAmbtTP.js";import"./af-delivery-progress-DIVMLuye.js";import"./af-empty-CKPy0Kv9.js";import"./af-notice-BucVNkNZ.js";import"./af-progress-line-C6TQztRm.js";import"./af-filter-register-Db34fcfr.js";import"./af-frame-mSPKg7lw.js";import{r as W}from"./frame-physical-tXlARv9S.js";import"./af-resize-handle-eLla7c8L.js";import"./af-menu-Db4InR6Y.js";import"./af-page-header-wY930d55.js";import"./af-segmented-DyoymlVw.js";import"./af-send-button-D0UrzT9n.js";import"./af-segmented-nav-CKCKPBzu.js";import"./af-skeleton-BFvBYn0_.js";import"./af-ticket-B-RFlEft.js";import"./frame-unit-CBUrNmAm.js";import"./wall-tabs-CxMI3-8r.js";var p=class extends B{constructor(...l){super(...l),this.tone="neutral",this.onImage=false,this.icon="",this.mark=false}static{this.styles=[E,R,S`:host{display: inline-flex;align-items: center;gap: var(--af-space-1);max-width: 100%;height: var(--af-chip-height);padding: 0 calc(var(--af-space-1) + var(--af-space-0));border-radius: var(--af-radius-sm);background: var(--af-surface-sunken);color: var(--af-text);font: var(--af-type-caption);white-space: nowrap;vertical-align: middle;}:host([on-image]){background: var(--af-on-image-scrim);color: var(--af-on-image);}:host([tone="success"]){--tone: var(--af-success);}:host([tone="sending"]){--tone: var(--af-sending);}:host([tone="warning"]){--tone: var(--af-warning);}:host([tone="danger"]){--tone: var(--af-danger);}:host([tone="accent"]){--tone: var(--af-accent);}.swatch{--swatch: var(--tone, var(--af-text-3));}af-icon{--af-icon-px: var(--af-icon-sm);}.text{overflow: hidden;text-overflow: ellipsis;}`]}render(){const l=this.icon?t`<af-icon name=${this.icon}></af-icon>`:this.mark?t`<span class="swatch" aria-hidden="true"></span>`:$;return t`${l}<span class="text"><slot></slot></span>`}};i([v({reflect:true})],p.prototype,"tone",void 0);i([v({type:Boolean,reflect:true,attribute:"on-image"})],p.prototype,"onImage",void 0);i([v()],p.prototype,"icon",void 0);i([v({type:Boolean})],p.prototype,"mark",void 0);p=i([x("af-chip")],p);var G=[{id:"rest",label:"Ruhe"},{id:"hover",label:"Hover"},{id:"pressed",label:"Gedr\xFCckt"},{id:"focus",label:"Fokus"},{id:"selected",label:"Gew\xE4hlt"},{id:"disabled",label:"Gesperrt"},{id:"loading",label:"L\xE4dt"}],s=n=>n==="hover"||n==="pressed"||n==="focus"?n:$,y=n=>({image_url:n.current_url,thumb_url:n.current_url,avg_color:n.avg_color,edge_light:false,focal:[.5,.5]}),m=[{id:"bl",name:"B\xFCro links",orientation:"portrait"}],N=[...m,{id:"sofa",name:"Sofa",orientation:"landscape"}],A=[1,2].flatMap(n=>_[n].flatMap(l=>L(n).map(h=>[n,l,h]))),k=F(300,A.map(([n,l,h])=>({gen:n,size:l,color:h,orientation:"landscape",sizeAssumed:false}))),r=class extends B{constructor(...l){super(...l),this.store=new M(this),this.seg="a",this.days=["Mo"],this.tab="a",this.choice="b",this.place="p2",this.why=false,this.slider=40,this.reg="all",this.on=true,this.level=40,this.confirmOpen=false}static{this.styles=[E,S`:host{display: block;padding-top: var(--af-space-4);scroll-padding-top: var(--af-space-12);}section{margin-bottom: var(--af-space-10);}h2{margin: 0 0 var(--af-space-4);font: var(--af-type-title);}.rule{max-width: var(--af-measure);margin: 0 0 var(--af-space-4);color: var(--af-text-2);font: var(--af-type-meta);}.row{display: flex;flex-wrap: wrap;align-items: center;gap: var(--af-space-4);margin-bottom: var(--af-space-4);}.wall{--u: calc(var(--af-space-1) + var(--af-space-0));display: flex;flex-wrap: wrap;gap: var(--af-space-8) calc(5 * var(--u));padding: var(--af-space-8) var(--af-space-6);background: var(--af-surface-wall);}.cap{margin: var(--af-space-4) 0 var(--af-space-2);color: var(--af-text-2);font: var(--af-type-meta);}.narrow{max-width: var(--af-popover-max);}.choices{display: grid;grid-template-columns: repeat(3, var(--af-thumb-lg));gap: var(--af-space-3);}.on-inverse{display: flex;flex-wrap: wrap;align-items: center;gap: var(--af-space-2);padding: var(--af-space-2) var(--af-space-3);background: var(--af-surface-inverse);color: var(--af-text-on-inverse);}.grab-box{position: relative;width: var(--af-thumb-lg);height: var(--af-thumb-lg);margin: var(--af-space-3);background: var(--af-surface-sunken);}.states{display: grid;gap: var(--af-space-6);}.states h3{margin: 0 0 var(--af-space-2);font: var(--af-type-ui-strong);}.states .cells{display: flex;flex-wrap: wrap;gap: var(--af-space-4) var(--af-space-5);}.states figure{display: grid;align-content: start;justify-items: start;gap: var(--af-space-2);min-width: var(--af-thumb-lg);margin: 0;}.states figcaption{color: var(--af-text-3);font: var(--af-type-meta);}.states .none{color: var(--af-text-3);font: var(--af-type-meta);}.states .unit{--u: calc(var(--af-space-0) * 2.5);padding: var(--af-space-4);background: var(--af-surface-wall);}.states .nav{height: var(--af-space-10);}.states .tabs{width: var(--af-popover-min);height: var(--af-space-10);}.states .bottom{width: min(var(--af-side-sheet), 100vw - var(--af-space-8));}.states .slider{width: var(--af-tile-min);}.real{display: flex;flex-wrap: wrap;align-items: flex-end;gap: var(--af-space-6);padding: var(--af-space-6);background: var(--af-surface-wall);}.real figure{margin: 0;}.thumb{width: var(--af-thumb-lg);}.states .framed{width: calc(var(--af-frame-mini) + var(--af-space-12));padding: var(--af-space-4);background: var(--af-surface-wall);}`]}render(){const l=this.store.value,h=l.state.frames,o=h.find(a=>a.current_url),c=o&&y(o);return t`<af-page-header heading="Kit" fact="Alle Bausteine in allen Zuständen"></af-page-header>
      <section>
        <h2>Buttons</h2>
        <p class="rule">Eine Höhe je Kontext: 36 px am Desktop, 44 px schmal, sm 28 px nur in Zeilen. Fünf Stufen, pro Fläche höchstens eine gefüllte (Primär oder Senden). Löschen als gefüllte Stufe gibt es nur in einer Bestätigung.</p>
        <div class="row">
          <af-send-button .targets=${m}></af-send-button>
          <af-send-button .targets=${N}></af-send-button>
          <af-send-button .targets=${m} busy></af-send-button>
          <af-send-button .targets=${m} disabled disabled-reason="Erst ein Bild wählen"></af-send-button>
        </div>
        <div class="row">
          <af-button variant="primary">Bild wählen</af-button>
          <af-button variant="secondary">Hochladen</af-button>
          <af-button variant="quiet" icon="save">Speichern</af-button>
          <af-button variant="destructive">Endgültig löschen</af-button>
          <af-button variant="destructive-quiet" icon="trash">Papierkorb leeren</af-button>
        </div>
        <div class="row">
          <af-button variant="primary" loading loading-label="Speichert …">Speichern</af-button>
          <af-button disabled disabled-reason="Erst ein Bild wählen">Senden</af-button>
          <af-button size="sm">In der Zeile</af-button>
          <af-icon-button icon="settings" label="Einstellungen"></af-icon-button>
          <af-icon-button icon="edit" toggle pressed label="Bearbeiten"></af-icon-button>
          <af-spinner></af-spinner>
        </div>
        <div class="row">
          <af-tool-group label="Werkzeuge">
            <af-icon-button icon="edit" label="Bearbeiten"></af-icon-button>
            <af-icon-button icon="fullscreen" label="Vollbild"></af-icon-button>
            <af-icon-button icon="more" label="Mehr"></af-icon-button>
          </af-tool-group>
          <af-tool-group label="Verlauf">
            <af-icon-button icon="undo" label="Rückgängig"></af-icon-button>
            <af-icon-button icon="redo" label="Wiederholen"></af-icon-button>
          </af-tool-group>
          <af-tool-group label="Zeitraum">
            <af-icon-button icon="previous" label="Vorheriger Tag"></af-icon-button>
            <af-icon-button icon="next" label="Nächster Tag"></af-icon-button>
            <af-button variant="quiet">Heute</af-button>
          </af-tool-group>
        </div>
      </section>
      ${this.renderStates()}
      <section>
        <h2>Felder</h2>
        <div class="row narrow">
          <af-field label="Name" placeholder="Wohnzimmer"></af-field>
          <af-field label="Fehler" error helper="Pflichtfeld" value="x"></af-field>
          <af-field variant="search" label="Suchen" placeholder="Suchen"></af-field>
          <af-switch label="Aktiv" .checked=${this.on} @af-change=${a=>this.on=a.detail}></af-switch>
          <af-slider label="Helligkeit" .value=${this.level} default-value="50" .format=${a=>`${a} %`} @af-input=${a=>this.level=a.detail}></af-slider>
        </div>
        <div class="row narrow">
          <af-segmented
            label="Modus"
            .options=${[{id:"a",label:"Kachel"},{id:"b",label:"Liste"}]}
            .value=${this.seg}
            @af-change=${a=>this.seg=a.detail}
          ></af-segmented>
        </div>
        <af-filter-register
          label="Zeigen"
          .options=${[{id:"all",label:"Alle",count:24},{id:"fav",label:"Favoriten",count:3},{id:"new",label:"Neu"}]}
          .value=${this.reg}
          @af-change=${a=>this.reg=a.detail}
        ></af-filter-register>
      </section>
      <section>
        <h2>Menü, Bestätigung</h2>
        <div class="row">
          <af-menu label="Aktionen" .items=${[{id:"a",label:"Umbenennen",icon:"edit"},{id:"b",label:"L\xF6schen",destructive:true}]}>
            <af-button slot="trigger">Menü</af-button>
          </af-menu>
          <af-button @click=${()=>this.confirmOpen=true}>Bestätigung</af-button>
          <af-confirm
            ?open=${this.confirmOpen}
            heading="Wirklich löschen?"
            text="Das lässt sich nicht rückgängig machen."
            confirm-label="Endgültig löschen"
            @af-cancel=${()=>this.confirmOpen=false}
            @af-confirm=${()=>this.confirmOpen=false}
          ></af-confirm>
        </div>
      </section>
      <section>
        <h2>Zeilen, Marken, Bildkacheln</h2>
        <div class="narrow">
          <af-list-item selected>
            <af-icon slot="leading" name="frames"></af-icon>Wohnzimmer<span slot="meta">Gewählt: die rote Linie am Rand</span>
            <af-chip slot="trailing" tone="success" mark>Bereit</af-chip>
          </af-list-item>
          <af-list-item><af-icon slot="leading" name="library"></af-icon>Bibliothek<span slot="meta">Eine Zeile als Knopf</span></af-list-item>
          <af-list-item checkable checked>Ein Haken am Rand</af-list-item>
          <af-list-item expandable><span slot="meta">Mit Detail</span>Aufklappbar<div slot="detail">Das Detail erscheint unter der Zeile.</div></af-list-item>
          <af-list-item static>Nur Information<span slot="trailing">42</span></af-list-item>
          <af-list-item disabled>Gesperrt</af-list-item>
        </div>
        <div class="row">
          <af-chip>Neutral</af-chip>
          <af-chip tone="success" mark>Bereit</af-chip>
          <af-chip tone="sending" mark>Sendet</af-chip>
          <af-chip tone="warning" mark>Akku niedrig</af-chip>
          <af-chip tone="danger" icon="alert">Fehler</af-chip>
          <af-chip icon="lock">Gesperrt</af-chip>
        </div>
        <div class="row">
          ${c?t`<af-thumb class="thumb" .image=${c} label="Bild" ratio="3/4" selectable selecting>
                <af-chip slot="overlay" on-image icon="lock">Gesperrt</af-chip>
              </af-thumb>`:$}
          <af-button variant="link">Mehr anzeigen</af-button>
          <af-banner variant="inline" tone="neutral" icon="info" open text="Ein Hinweis im Fluss der Seite."></af-banner>
        </div>
        <div class="row narrow">
          <af-segmented
            variant="cards"
            label="Ziel"
            .options=${[{id:"a",label:"Rahmen",icon:"frames",meta:"Direkt senden"},{id:"b",label:"Ort",icon:"library",meta:"Alle Rahmen dort"}]}
            .value=${this.seg}
            @af-change=${a=>this.seg=a.detail}
          ></af-segmented>
          <af-segmented
            multiple
            label="Tage"
            .options=${["Mo","Di","Mi","Do","Fr"].map(a=>({id:a,label:a}))}
            .values=${this.days}
            @af-change=${a=>this.days=a.detail}
          ></af-segmented>
          <af-segmented-nav mode="tabs" label="Orte" .items=${[{id:"a",label:"B\xFCro",href:"",count:3},{id:"b",label:"Flur",href:"",count:2}]} .value=${this.tab} @af-change=${a=>this.tab=a.detail}></af-segmented-nav>
          <af-field variant="inline" value="Name direkt ändern"></af-field>
          <af-field variant="value" chars="2" type="number" stepper min="0" max="60" step="5" unit="min" value="15" label="Pause"></af-field>
          <af-field variant="value" chars="3" type="decimal" unit="%" value="100" menu menu-label="Zoomstufen" label="Zoom"></af-field>
          <af-switch label="Mit Beschreibung" description="Eine zweite Zeile unter dem Namen"></af-switch>
          <af-disclosure variant="row" heading="Zeile mit Meta"><span slot="meta">3 Bilder</span>Inhalt</af-disclosure>
          <af-disclosure variant="inline" heading="Warum?">Weil es so ist.</af-disclosure>
        </div>
      </section>
      <section>
        <h2>Wahl, Orte, Griffe</h2>
        <p class="rule">Eine Kachel (af-thumb) für jede Wahl aus Bildern oder Rahmen: radio in einer Gruppe, gedrückt als Schalter, bare um fremden Inhalt. Die Pfeiltasten wählen, ein Tabstopp je Gruppe.</p>
        <div class="choices" role="radiogroup" aria-label="Wand">
          ${["a","b","c"].map(a=>t`<af-thumb radio ratio="3/4" label=${`Wand ${a}`} ?selected=${this.choice===a} @click=${()=>this.choice=a}>
              ${c?t`<af-image slot="media" thumb=${c.thumb_url} avg-color=${c.avg_color??""} alt=""></af-image>`:t`<af-icon slot="media" name="frames"></af-icon>`}
              <span slot="caption">Wand ${a}</span><span slot="meta">Bereit</span>
            </af-thumb>`)}
        </div>
        <div class="row">
          <af-thumb pressed ?selected=${this.why} label="Gedrückt" ratio="1" @click=${()=>this.why=!this.why}><af-icon slot="media" name="frames"></af-icon><span slot="caption">Als Schalter</span></af-thumb>
          <af-thumb pressed bare label="Nur die Fläche" @click=${()=>this.why=!this.why}><af-chip slot="media">Bare</af-chip></af-thumb>
          <af-thumb disabled ratio="1" label="Gesperrt"><af-icon slot="media" name="library"></af-icon><span slot="caption">Gesperrt</span></af-thumb>
        </div>
        <div class="narrow" role="radiogroup" aria-label="Ziel">
          <af-list-item radio ?selected=${this.choice==="a"} @af-activate=${()=>this.choice="a"}>Büro<span slot="meta">2 Rahmen</span></af-list-item>
          <af-list-item radio ?selected=${this.choice==="b"} @af-activate=${()=>this.choice="b"}>Flur<span slot="meta">1 Rahmen</span></af-list-item>
          <af-list-item radio ?selected=${this.choice==="c"} @af-activate=${()=>this.choice="c"}>Wohnzimmer<span slot="meta">3 Rahmen</span></af-list-item>
        </div>
        <div class="narrow">
          <af-segmented-nav
            mode="tabs"
            label="Orte"
            .items=${["B\xFCro","Flur","Wohnzimmer","Schlafzimmer","K\xFCche","G\xE4stezimmer","Keller"].map((a,u)=>({id:`p${u}`,label:a,href:"",count:u+1}))}
            .value=${this.place}
            @af-change=${a=>this.place=a.detail}
          >
            <af-button variant="quiet" size="sm" icon="plus">Ort</af-button>
          </af-segmented-nav>
        </div>
        <div>
          <af-segmented-nav
            mode="steps"
            label="Kapitel"
            done-label="erledigt"
            .items=${[{id:"a",label:"Rahmen",href:"",done:true},{id:"b",label:"Wand",href:""},{id:"c",label:"Bild",href:""},{id:"d",label:"Diashow",href:""}]}
            .value=${"b"}
          ></af-segmented-nav>
        </div>
        <div class="row">
          <div class="grab-box">
            <af-resize-handle corner="nw" pointer-only label="Ecke oben links"></af-resize-handle>
            <af-resize-handle corner="se" label="Ecke unten rechts"></af-resize-handle>
          </div>
          <af-resize-handle value=${this.slider} min="0" max="100" step="5" label="Breite" @af-change=${a=>this.slider=a.detail}></af-resize-handle>
          <af-resize-handle expandable ?expanded=${this.why} label="Info" @click=${()=>this.why=!this.why}></af-resize-handle>
        </div>
        <div class="row">
          <af-button variant="link" expanded=${String(this.why)} @click=${()=>this.why=!this.why}>Warum?</af-button>
          <af-field variant="value" chars="4" type="decimal" stepper min="1" max="24" step="0.5" unit="Std." value="1.5" label="Takt"></af-field>
        </div>
        <div class="narrow">
          <af-bottom-nav
            mode="actions"
            label="Auswahl"
            .items=${[{id:"send",label:"Senden",href:"",icon:"send",tone:"send"},{id:"album",label:"Zum Album",href:"",icon:"album"},{id:"trash",label:"Papierkorb",href:"",icon:"trash",tone:"destructive",disabled:true}]}
          ></af-bottom-nav>
        </div>
        <div class="on-inverse">
          <af-button inverse variant="quiet">Abbrechen</af-button>
          <af-button inverse variant="destructive-quiet" icon="trash">Löschen</af-button>
          <af-button inverse variant="primary" icon="album">Zum Album</af-button>
        </div>
      </section>
      <section>
        <h2>Banner und leere Zustände</h2>
        <af-banner open tone="yellow" text="Beispielhinweis"></af-banner>
        <af-empty headline="Nichts da" text="Hier erscheint, was du anlegst."></af-empty>
        <af-empty headline="Noch keine Bilder" text="Lade Bilder hoch oder hole sie aus den Medien."
          ><af-icon slot="art" name="library"></af-icon
        ></af-empty>
        <p class="cap">Leerer Zustand: Seite mit Objekt, Ursachen und Folgeaktion</p>
        <af-empty
          headline="Kein Rahmen gefunden"
          lead="In deinem Konto ist noch kein Rahmen."
          text="Prüfe in der SwitchBot-App, ob der Rahmen eingerichtet ist."
          .causes=${["Der Rahmen ist nicht eingerichtet.","Die Cloud ist ausgeschaltet."]}
          hint="Danach kannst du erneut suchen."
        >
          <af-frame slot="object" state="empty" .scale=${k}></af-frame>
          <af-button variant="primary">Erneut suchen</af-button>
          <af-button slot="after" variant="quiet">Hilfe öffnen</af-button>
        </af-empty>
        <p class="cap">Leerer Zustand: Abschnitt</p>
        <af-empty tier="section" headline="Noch kein Verlauf"><af-button variant="quiet">Aktualisieren</af-button></af-empty>
        <p class="cap">Hinweis (notice) in vier Tönen und als Ablehnung</p>
        <af-notice tone="danger" rule text="Die Datei ist zu groß." detail="Höchstens 20 MB."><af-button variant="quiet">Andere wählen</af-button></af-notice>
        <af-notice tone="warning" text="Der Rahmen ist gerade offline."></af-notice>
        <af-notice tone="neutral" text="Es gibt nichts zu tun." detail="Alles ist aktuell."></af-notice>
        <af-notice tone="ok" text="Gespeichert."></af-notice>
        <p class="cap">Ladezustand mit Linie</p>
        <af-progress-line text="Rahmen werden geladen"></af-progress-line>
        <p class="cap">Platzhalter beim Laden</p>
        <af-skeleton style="--af-skeleton-w:var(--af-popover-min);--af-skeleton-h:var(--af-icon-size)"></af-skeleton>
      </section>
      <section>
        <h2>Rahmen</h2>
        <div class="wall">${h.map(a=>t`<af-frame-unit device-id=${a.info.device_id}></af-frame-unit>`)}</div>
      </section>
      <section>
        <h2>Echte Rahmen, ein Maßstab</h2>
        <div class="real">
          ${A.map(([a,u,e])=>t`<figure>
              <af-frame
                gen=${a}
                size=${u}
                color=${e}
                orientation="landscape"
                .scale=${k}
                src=${o?.current_url??""}
                avg-color=${o?.avg_color??""}
                alt=""
                .sweep=${false}
              ></af-frame>
              <figcaption class="cap">Gen ${a}, ${W(u)}, ${w(`frames.color.${e}`)}</figcaption>
            </figure>`)}
        </div>
      </section>
      <section>
        <h2>Lieferphasen</h2>
        ${l.state.deliveries.map(a=>t`<af-delivery-progress .delivery=${a} style="margin-bottom:var(--af-space-3)"></af-delivery-progress>`)}
      </section>`}renderStates(){const l=this.store.value.state,h=l.frames[0]?.info.device_id??"",o=l.frames.find(e=>e.current_url),c=o&&Z(o.info),a=(e,f,g,z="")=>b=>b==="selected"?null:t`<af-button
            variant=${e}
            icon=${z}
            data-force=${s(b)}
            data-force-target="button"
            ?disabled=${b==="disabled"}
            ?loading=${b==="loading"}
            loading-label=${g}
            disabled-reason="Erst ein Bild wählen"
            >${f}</af-button
          >`,u=[{name:"Prim\xE4r",loads:true,cell:a("primary","Bild w\xE4hlen","W\xE4hlt \u2026")},{name:"Sekund\xE4r",loads:true,cell:a("secondary","Hochladen","L\xE4dt hoch \u2026")},{name:"Leise",loads:true,cell:a("quiet","Speichern","Speichert \u2026","save")},{name:"L\xF6schen",loads:true,cell:a("destructive","Endg\xFCltig l\xF6schen","L\xF6scht \u2026")},{name:"L\xF6schen leise",loads:true,cell:a("destructive-quiet","Papierkorb leeren","Leert \u2026","trash")},{name:"Senden",loads:true,cell:e=>e==="selected"?null:t`<af-send-button
                .targets=${m}
                data-force=${s(e)}
                data-force-target="button"
                ?disabled=${e==="disabled"}
                ?busy=${e==="loading"}
                disabled-reason="Erst ein Bild wählen"
              ></af-send-button>`},{name:"Symbol",cell:e=>t`<af-icon-button icon="edit" label="Bearbeiten" toggle ?pressed=${e==="selected"} data-force=${s(e)} data-force-target="button" ?disabled=${e==="disabled"}></af-icon-button>`},{name:"Seite",cell:e=>e==="disabled"?null:t`<af-icon-button icon="settings" label="Einstellungen" ?current=${e==="selected"} data-force=${s(e)} data-force-target="button"></af-icon-button>`},{name:"Schalter",cell:e=>t`<af-switch label="Aktiv" ?checked=${e==="selected"} data-force=${s(e)} data-force-target="button" ?disabled=${e==="disabled"}></af-switch>`},{name:"Segmente",cell:e=>e==="disabled"?null:t`<af-segmented
                label="Modus"
                .options=${[{id:"a",label:"Kachel"},{id:"b",label:"Liste"}]}
                value=${e==="selected"?"b":"a"}
                data-force=${s(e)}
                data-force-target="button:nth-of-type(2)"
              ></af-segmented>`},{name:"Register",cell:e=>e==="disabled"?null:t`<af-filter-register
                label="Zeigen"
                .options=${[{id:"all",label:"Alle"},{id:"fav",label:"Favoriten"}]}
                value=${e==="selected"?"fav":"all"}
                data-force=${s(e)}
                data-force-target="button:nth-of-type(2)"
              ></af-filter-register>`},{name:"Navigation",cell:e=>e==="disabled"?null:t`<af-segmented-nav
                class="nav"
                label="Bereiche"
                .items=${[{id:"a",label:"Wand",href:"#a"},{id:"b",label:"Rahmen",href:"#b"}]}
                current=${e==="selected"?"b":"a"}
                data-force=${s(e)}
                data-force-target="a:nth-of-type(2)"
              ></af-segmented-nav>`},{name:"Orte",cell:e=>e==="disabled"?null:t`<af-wall-tabs
                class="tabs"
                label="Orte"
                .tabs=${[{id:"a",label:"B\xFCro",count:3},{id:"b",label:"Flur",count:2}]}
                value=${e==="selected"?"b":"a"}
                data-force=${s(e)}
                data-force-target=".tab:nth-of-type(2)"
              ></af-wall-tabs>`},{name:"Leiste unten",cell:e=>e==="disabled"?null:t`<af-bottom-nav
                class="bottom"
                label="Bereiche"
                .items=${D.map(f=>({id:f.id,icon:f.icon,label:w(f.labelKey),href:`#${f.id}`}))}
                current=${e==="selected"?"frames":"wall"}
                data-force=${s(e)}
                data-force-target="a:nth-of-type(2)"
              ></af-bottom-nav>`},{name:"Regler",cell:e=>e==="selected"?null:t`<af-slider class="slider" label="Rand" value="40" data-force=${s(e)} data-force-target="input" ?disabled=${e==="disabled"}></af-slider>`},{name:"Feld",cell:e=>e==="selected"||e==="pressed"?null:t`<af-field label="Name" placeholder="Wohnzimmer" data-force=${s(e)} data-force-target=".box" ?disabled=${e==="disabled"}></af-field>`},{name:"Bild",cell:e=>e==="disabled"||!o?null:t`<af-thumb
                .image=${y(o)}
                label="Bild"
                selectable
                ratio="3/4"
                ?selected=${e==="selected"}
                data-lab-force=${s(e)}
              ></af-thumb>`},{name:"Rahmen allein",cell:e=>e==="hover"||e==="pressed"||e==="disabled"||!o||!c?null:t`<div class="framed">
                <af-frame
                  gen=${c.gen}
                  size=${c.size}
                  color=${c.color}
                  orientation=${c.orientation}
                  interactive
                  ?selected=${e==="selected"}
                  src=${o.current_url??""}
                  avg-color=${o.avg_color??""}
                  alt=""
                  data-force=${s(e)}
                  data-force-target=".frame"
                ></af-frame>
              </div>`},{name:"Rahmen",cell:e=>e==="selected"||e==="disabled"||!h?null:t`<div class="unit">
                <af-frame-unit device-id=${h} data-force=${s(e)} data-force-target=${e==="focus"?".hang":".unit"}></af-frame-unit>
              </div>`}];return t`<section id="states">
      <h2>Zustände</h2>
      <p class="rule">
        Ein System für alle Bedienelemente: nichts wird hinter ein Element gemalt. Hover und Gedrückt ändern Schrift, Rand oder Markierung, ein Ring zeigt den Fokus, Tinte oder Rot mit Fettschrift und gefülltem Symbol zeigt Gewählt. Am Bild bleiben Auswahl und Fokus neutral. Gesperrte Knöpfe sind grau und gedimmt, ladende behalten ihre Farbe und zeigen den Kreisel. Übergänge 120 ms, nur Deckkraft, Bewegung und Farbe, ohne Layoutsprung.
      </p>
      <div class="states">
        ${u.map(e=>t`<div>
            <h3>${e.name}</h3>
            <div class="cells">
              ${G.map(f=>{const g=f.id==="loading"&&!e.loads?null:e.cell(f.id);return t`<figure>
                  <figcaption>${f.label}</figcaption>
                  ${g??t`<span class="none">entfällt</span>`}
                </figure>`})}
            </div>
          </div>`)}
      </div>
    </section>`}};i([d()],r.prototype,"seg",void 0);i([d()],r.prototype,"days",void 0);i([d()],r.prototype,"tab",void 0);i([d()],r.prototype,"choice",void 0);i([d()],r.prototype,"place",void 0);i([d()],r.prototype,"why",void 0);i([d()],r.prototype,"slider",void 0);i([d()],r.prototype,"reg",void 0);i([d()],r.prototype,"on",void 0);i([d()],r.prototype,"level",void 0);i([d()],r.prototype,"confirmOpen",void 0);r=i([x("af-kit-view")],r);export{r as AfKitView};
