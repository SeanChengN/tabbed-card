import { LitElement, html, css, PropertyValues } from "lit";
import { customElement, property, state } from "lit/decorators.js";
import { repeat } from "lit/directives/repeat.js";
import type { HomeAssistant, LovelaceCardEditor } from "custom-card-helpers";
import type { ResponsiveGridConfig } from "./types";
import { ChildCards } from "./child-cards";
import { childConfig, gridColumns, gridSettings, validateGrid } from "./grid-layout";

@customElement('tabbed-card-grid')
export class TabbedCardGrid extends LitElement {
  static styles = css`
    :host { display: block; min-width: 0; width: 100%; }
    .grid { display: grid; align-items: start; min-width: 0; }
    .child { min-width: 0; width: 100%; }
  `;

  @property({attribute: false}) public hass?: HomeAssistant;
  @state() private columns = 1;
  private config?: ResponsiveGridConfig;
  private width = 0;
  private observer?: ResizeObserver;
  private childrenState = new ChildCards(() => this.requestUpdate());

  static async getConfigElement(): Promise<LovelaceCardEditor> {
    return document.createElement('tabbed-card-editor');
  }

  static getStubConfig() { return {type: 'custom:tabbed-card-grid', cards: []}; }

  public setConfig(config: ResponsiveGridConfig) {
    validateGrid(config);
    this.config = structuredClone(config);
    this.columns = gridColumns(this.width, config);
    this.childrenState.configure(config.cards.map(childConfig));
  }

  connectedCallback() {
    super.connectedCallback();
    this.childrenState.setHass(this.hass);
    this.childrenState.connect();
    this.observer = new ResizeObserver(entries => {
      if (!this.isConnected || !this.config) return;
      this.width = entries[0]?.contentRect.width ?? 0;
      const columns = gridColumns(this.width, this.config);
      if (columns !== this.columns) this.columns = columns;
    });
    this.observer.observe(this);
  }

  disconnectedCallback() {
    this.observer?.disconnect();
    this.observer = undefined;
    this.width = 0; this.columns = 1;
    this.childrenState.disconnect();
    super.disconnectedCallback();
  }

  protected willUpdate(changed: PropertyValues) {
    if (changed.has('hass')) this.childrenState.setHass(this.hass);
  }

  public async getCardSize(): Promise<number> {
    const sizes = await Promise.all(this.childrenState.entries.map(async entry => {
      try { return await entry.card?.getCardSize?.() || 1; } catch { return 1; }
    }));
    let total = 0, row = 0, occupied = 0;
    sizes.forEach((size, index) => {
      const full = this.config?.cards[index]?.tabbed_grid?.span === 'full';
      if (full && occupied) { total += row; row = 0; occupied = 0; }
      row = Math.max(row, size); occupied += full ? this.columns : 1;
      if (occupied === this.columns) { total += row; row = 0; occupied = 0; }
    });
    return Math.max(1, total + row);
  }

  public getGridOptions() { return {columns: 12, rows: 'auto', min_columns: 1, min_rows: 1}; }

  render() {
    if (!this.config) return html``;
    const {gap} = gridSettings(this.config);
    return html`<div class="grid" style=${`grid-template-columns: repeat(${this.columns}, minmax(0, 1fr)); gap: ${gap}px`}>
      ${repeat(this.childrenState.entries, entry => entry, (entry, index) => html`
        <div class="child" data-tabbed-grid-card .config=${this.config!.cards[index]}
          style=${this.config!.cards[index].tabbed_grid?.span === 'full' ? 'grid-column: 1 / -1' : ''}>
          ${entry.card ?? html`<span role="status">Loading card…</span>`}
        </div>`)}
    </div>`;
  }
}

declare global {
  interface HTMLElementTagNameMap { 'tabbed-card-grid': TabbedCardGrid; }
}

(window as any).customCards = (window as any).customCards || [];
(window as any).customCards.push({type: 'tabbed-card-grid', name: 'Tabbed Card responsive grid', description: 'Container-width responsive cards. Included with Tabbed Card.'});
