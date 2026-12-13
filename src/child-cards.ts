import type { HomeAssistant, LovelaceCard } from "custom-card-helpers";
import type { CardConfig } from "./types";

export interface ChildCard {
  config: CardConfig;
  signature: string;
  card?: LovelaceCard;
  pending?: Promise<void>;
  token: number;
  requested?: boolean;
  listener?: EventListener;
}

// Owns only direct children. Detached, already-created cards remain reusable;
// pending results and listeners are invalidated when their owner disconnects.
export class ChildCards {
  public entries: ChildCard[] = [];
  private active = false;
  private hass?: HomeAssistant;
  private helpers?: Promise<any>;
  private eager = true;

  constructor(private changed: () => void) {}

  configure(configs: CardConfig[], eager = true) {
    this.eager = eager;
    const available = [...this.entries];
    this.entries = configs.map(config => {
      const signature = JSON.stringify(config);
      const index = available.findIndex(entry => entry.signature === signature);
      if (index >= 0) return available.splice(index, 1)[0];
      return {config: structuredClone(config), signature, token: 0};
    });
    available.forEach(entry => this.invalidate(entry));
    if (this.active) this.entries.forEach(entry => {
      if (this.eager || entry.requested) this.ensure(entry);
    });
    this.changed();
  }

  activate(index: number) {
    const entry = this.entries[index];
    if (!entry) return;
    entry.requested = true;
    if (!this.active) return;
    if (entry.card) this.sendHass(entry.card);
    else this.ensure(entry);
  }

  connect() {
    this.active = true;
    this.entries.forEach(entry => {
      if (entry.card) { this.bind(entry); this.sendHass(entry.card); }
      else if (this.eager || entry.requested) this.ensure(entry);
    });
  }

  disconnect() {
    this.active = false;
    this.entries.forEach(entry => this.invalidate(entry));
  }

  setHass(hass?: HomeAssistant) {
    if (!hass?.states) return;
    this.hass = hass;
    if (this.active) this.entries.forEach(entry => { if (entry.card) this.sendHass(entry.card); });
  }

  private sendHass(card: LovelaceCard) {
    if (this.hass) card.hass = this.hass;
  }

  private invalidate(entry: ChildCard) {
    entry.token++;
    entry.pending = undefined;
    if (entry.listener) entry.card?.removeEventListener('ll-rebuild', entry.listener);
    entry.listener = undefined;
  }

  private bind(entry: ChildCard) {
    if (entry.listener || !entry.card) return;
    entry.listener = event => {
      event.stopPropagation();
      this.ensure(entry, true);
    };
    entry.card.addEventListener('ll-rebuild', entry.listener);
  }

  private ensure(entry: ChildCard, rebuild = false) {
    if (!this.active || entry.pending || (entry.card && !rebuild)) return;
    const token = ++entry.token;
    const current = () => this.active && entry.token === token && this.entries.includes(entry);
    entry.pending = (async () => {
      let card: LovelaceCard;
      try {
        this.helpers ??= Promise.resolve().then(() => (window as any).loadCardHelpers());
        const helpers = await this.helpers;
        if (!current()) return;
        card = await helpers.createCardElement(structuredClone(entry.config));
        if (!current()) return;
        this.sendHass(card);
      } catch (error) {
        if (!current()) return;
        // A rejected helper can be retried on a later rebuild/reconnect.
        this.helpers = undefined;
        console.error('Tabbed Card child creation failed:', error);
        card = Object.assign(document.createElement('div'), {getCardSize: () => 1, setConfig: () => {}}) as LovelaceCard;
        card.setAttribute('role', 'alert');
        card.textContent = `Cannot create ${entry.config.type}: ${error instanceof Error ? error.message : String(error)}`;
      }
      if (!current()) return;
      if (entry.listener) entry.card?.removeEventListener('ll-rebuild', entry.listener);
      entry.listener = undefined;
      entry.card = card;
      this.bind(entry);
      entry.pending = undefined;
      this.changed();
    })().finally(() => { if (current()) entry.pending = undefined; });
  }
}
