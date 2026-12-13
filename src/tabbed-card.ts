import { LitElement, html, css, PropertyValueMap, nothing } from "lit";
import { customElement, state, property, eventOptions } from "lit/decorators.js";
import { styleMap } from "lit/directives/style-map.js";
import { ifDefined } from "lit/directives/if-defined.js";
import {
  HomeAssistant,
  LovelaceCard,
  LovelaceCardConfig,
  LovelaceCardEditor,
} from "custom-card-helpers";
import "./registry-patch.ts";
import "./tabbed-card-editor";
import "./responsive-grid";
import "@material/mwc-tab-bar";
import "@material/mwc-tab";

interface mwcTabBarEvent extends Event {
  detail: {
    index: number;
  };
}

import type { TabConfig, TabbedCardConfig } from "./types";
import { defaultIndex } from "./editor-model";
import { readAt } from "./editor-model";
import { tabLayout } from "./tab-layout";
import { ChildCards } from "./child-cards";
import { SELECTION_EVENT, getSelection, previewMatches, findPreviewTarget } from "./editor-preview";

interface RenderedTab {
  card?: LovelaceCard;
  attributes?: TabConfig["attributes"];
  styles?: TabConfig["styles"];
}

@customElement("tabbed-card")
export class TabbedCard extends LitElement {
  static styles = css`
    :host, section, article { min-width: 0; }
    /* MWC centers a 24px icon slot. Avoid HA's inline SVG baseline shifting
       the glyph down inside that slot, including when the icon is stacked. */
    mwc-tab > ha-icon[slot="icon"] {
      display: flex;
      align-items: center;
      justify-content: center;
      width: 24px;
      height: 24px;
      line-height: 0;
    }
  `;

  @property({ attribute: false }) public hass!: HomeAssistant;
  @property({type: Boolean}) public preview = false;
  @property({type: Boolean}) public editMode = false;
  private _outlined?: {element: HTMLElement; outline: string; offset: string};
  private _selectionListener = () => {
    if (!previewMatches(this._config, this.preview, this.editMode)) { this._clearOutline(); return; }
    const path = getSelection()!.path;
    if (path[0] === 'tabs' && typeof path[1] === 'number') this.selectedTabIndex = path[1];
    this.requestUpdate();
  };
  @property() protected selectedTabIndex = 0;
  @state() private _config!: TabbedCardConfig;
  private _children = new ChildCards(() => this.requestUpdate());
  private get _tabs(): RenderedTab[] {
    return this._config.tabs.map((tab, index) => ({
      styles: tab.styles,
      attributes: {...this._config.attributes, ...tab.attributes},
      card: this._children.entries[index]?.card,
    }));
  }
  @property() protected _styles = {
    "--mdc-theme-primary": "var(--primary-text-color)", // Color of the activated tab's text, indicator, and ripple.
    "--mdc-tab-text-label-color-default":
      "rgba(var(--rgb-primary-text-color), 0.8)", // Color of an unactivated tab label.
    "--mdc-tab-color-default": "rgba(var(--rgb-primary-text-color), 0.7)", // Color of an unactivated icon.
    "--mdc-typography-button-font-size": "14px",
  };

  connectedCallback() {
    super.connectedCallback();
    this._children.setHass(this.hass);
    this._children.connect();
    window.addEventListener(SELECTION_EVENT, this._selectionListener);
    this._selectionListener();
  }

  disconnectedCallback() {
    this._children.disconnect();
    window.removeEventListener(SELECTION_EVENT, this._selectionListener);
    this._clearOutline();
    super.disconnectedCallback();
  }

  private _clearOutline() {
    if (!this._outlined) return;
    const {element, outline, offset} = this._outlined;
    element.style.outline = outline; element.style.outlineOffset = offset;
    this._outlined = undefined;
  }

  @eventOptions({capture: true})
  private _guardPopupEditor(event: Event) {
    if (!this.preview && !this.editMode) return;
    const path = event.composedPath();
    const popup = path.some(node => {
      const config = (node as HTMLElement & {config?: LovelaceCardConfig}).config;
      return config?.type === 'custom:bubble-card' && config.card_type === 'pop-up' && Array.isArray(config.cards);
    });
    if (!popup) return;
    // Bubble's Add button invokes its global editor directly. Edit uses a HA
    // event; catch it before Bubble's inner sortable can reuse the root dialog.
    if (event.type === 'click' && !path.some(node =>
      node instanceof Element && node.classList.contains('bubble-cards-add-button'))) return;
    event.preventDefault();
    event.stopImmediatePropagation();
    this.dispatchEvent(new CustomEvent('hass-notification', {
      bubbles: true, composed: true,
      detail: {message: 'Edit popup cards using the Tabbed Card editor on the left.'},
    }));
  }

  protected updated() {
    this._clearOutline();
    if (!previewMatches(this._config, this.preview, this.editMode)) return;
    const root = this._tabs?.[this.selectedTabIndex]?.card;
    if (!root) return;
    const target = findPreviewTarget(root, readAt(this._config, getSelection()!.path));
    this._outlined = {element: target, outline: target.style.outline, offset: target.style.outlineOffset};
    target.style.outline = '2px solid var(--primary-color, #03a9f4)'; target.style.outlineOffset = '-2px';
  }

  static async getConfigElement(): Promise<LovelaceCardEditor> {
    return document.createElement("tabbed-card-editor");
  }

  static getStubConfig() {
    return {
      options: {},
      tabs: [{ card: { type: "entity", entity: "sun.sun" }, attributes: { label: "Sun" } }],
    };
  }

  public setConfig(config: TabbedCardConfig) {
    if (!config || !Array.isArray(config.tabs) || !config.tabs.length) {
      throw new Error("A non-empty tabs array is required.");
    }
    if (config.tabs.some(tab => !tab?.card || typeof tab.card.type !== 'string')) throw new Error('Each tab needs a card type.');
    if (config.options?.lazyLoad !== undefined && typeof config.options.lazyLoad !== 'boolean') throw new Error('options.lazyLoad must be a boolean.');
    if (!this._config || this._config.options?.defaultTabIndex !== config.options?.defaultTabIndex) {
      this.selectedTabIndex = defaultIndex(config);
    } else {
      this.selectedTabIndex = Math.min(this.selectedTabIndex, Math.max(0, config.tabs.length - 1));
    }
    this._config = structuredClone(config);

    this._styles = {
      ...this._styles,
      ...this._config.styles,
    };

    this._children.setHass(this.hass);
    this._children.configure(config.tabs.map(tab => tab.card), config.options?.lazyLoad !== true);
    this._selectionListener();
  }

  protected willUpdate(
    _changedProperties: PropertyValueMap<any> | Map<PropertyKey, unknown>,
  ): void {
    if (_changedProperties.has("hass")) this._children.setHass(this.hass);
    if (_changedProperties.has('selectedTabIndex') || _changedProperties.has('_config')) {
      this._children.activate(this.selectedTabIndex);
    }
  }

  public async getCardSize(): Promise<number> {
    try { return await this._children.entries[this.selectedTabIndex]?.card?.getCardSize?.() || 1; }
    catch { return 1; }
  }

  render() {
    if (!this._config) {
      return html``;
    }

    return html`
      <mwc-tab-bar
        @MDCTabBar:activated=${(ev: mwcTabBarEvent) => {
          const index = ev.detail.index;
          if (Number.isInteger(index) && index >= 0 && index < this._config.tabs.length) this.selectedTabIndex = index;
        }}
        style=${styleMap(this._styles)}
        .activeIndex=${this.selectedTabIndex}
      >
        <!-- no horizontal scrollbar shown when tabs overflow in chrome -->
        ${this._tabs.map(
          (tab) =>
            html`
              <mwc-tab
                style=${styleMap({...tab?.styles, ...tabLayout(this._config.options?.tabWidthMode)})}
                label="${tab?.attributes?.label || nothing}"
                ?hasImageIcon=${tab?.attributes?.icon}
                ?isFadingIndicator=${tab?.attributes?.isFadingIndicator}
                ?minWidth=${this._config.options?.tabWidthMode === 'dynamic' || (this._config.options?.tabWidthMode !== 'equal' && tab?.attributes?.minWidth)}
                ?isMinWidthIndicator=${tab?.attributes?.isMinWidthIndicator}
                ?stacked=${tab?.attributes?.stacked}
              >
                ${tab?.attributes?.icon
                ? html`<ha-icon
                      slot="icon"
                      icon="${tab?.attributes?.icon}"
                    ></ha-icon>`
                : html``}
              </mwc-tab>
            `,
        )}
      </mwc-tab-bar>
      <section
        @click=${this._guardPopupEditor}
        @ll-edit-card=${this._guardPopupEditor}
        @ll-create-card=${this._guardPopupEditor}
      >
        <article>
          ${this._tabs[this.selectedTabIndex]?.card ?? html`<span role="status">Loading card…</span>`}
        </article>
      </section>
    `;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    "tabbed-card": TabbedCard;
  }
}

(window as any).customCards = (window as any).customCards || [];
(window as any).customCards.push({
  type: "tabbed-card",
  name: "Tabbed Card",
  description: "A tabbed card of cards.",
});
