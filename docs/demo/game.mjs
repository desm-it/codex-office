import { OfficeMotion, tile } from './game-model.mjs';
import { OfficeArt } from './game-art.mjs';

export class OfficeGame {
  constructor(options) {
    try { this.start(options); }
    catch (error) {
      this.reportRenderFailure(error);
      throw error;
    }
  }

  start({ map, canvas, hotspots, openDesk, onMotion, compact = () => map.clientWidth < 610 }) {
    this.map = map;
    this.hotspots = hotspots;
    this.openDesk = openDesk;
    this.onMotion = onMotion;
    this.lastMotion = 0;
    this.compact = compact;
    this.motion = new OfficeMotion(this.map.clientWidth > 0 && this.compact());
    this.art = new OfficeArt(canvas, this.motion.layout);
    this.people = [];
    this.targets = new Map();
    if (this.hotspots) {
      this.codex = document.createElement('button');
      this.codex.type = 'button';
      this.codex.className = 'target';
      this.codex.dataset.id = 'codex';
      this.codex.title = 'Open Codex’s desk';
      this.codex.setAttribute('aria-label', this.codex.title);
      this.codex.addEventListener('click', () => this.openDesk('codex', this.codex));
      this.codexActor = this.codex.cloneNode();
      this.codexActor.tabIndex = -1;
      this.codexActor.classList.add('codex-target');
      this.codexActor.addEventListener('click', () => this.openDesk('codex', this.codex));
      this.hotspots.append(this.codex, this.codexActor);
    }
    this.placeTargets();
    this.resizeObserver = new ResizeObserver(() => this.renderSafely(() => this.resize()));
    this.resizeObserver.observe(map);
    window.addEventListener('resize', () => this.renderSafely(() => this.resize()));
    this.reduced = matchMedia('(prefers-reduced-motion: reduce)');
    this.previous = 0;
    this.paint = (now, maxFrameGap) => {
      if (now - this.previous < 15) return;
      const elapsed = this.previous ? Math.min((now - this.previous) / 1000, maxFrameGap) : 0;
      this.previous = now;
      const time = this.wallTime(now);
      if (this.reduced.matches) this.motion.tick(elapsed, time, true, true);
      else for (let remaining = elapsed; remaining > 0;) {
        const step = Math.min(remaining, .045);
        this.motion.tick(step, time, false, true);
        remaining -= step;
      }
      this.art.draw(this.motion, true);
      this.placePeople();
      if (this.onMotion && now - this.lastMotion > 160) {
        this.lastMotion = now;
        this.onMotion(this.motion);
      }
      if (!this.rendered) {
        this.rendered = true;
        window.dispatchEvent(new Event('office:render-ready'));
      }
    };
    const animation = now => {
      if (this.renderFailed) return;
      if (this.isVisible()) this.renderSafely(() => this.paint(now, .12));
      else this.pauseAt(now);
      requestAnimationFrame(animation);
    };
    this.syncFallbackClock = () => {
      clearInterval(this.fallbackClock);
      this.pauseAt(performance.now());
      if (this.isVisible()) this.renderSafely(() => this.resize());
      else if (document.hidden && !this.renderFailed) {
        this.fallbackClock = setInterval(() => this.pauseAt(performance.now()), 110);
      }
    };
    document.addEventListener('visibilitychange', this.syncFallbackClock);
    this.syncFallbackClock();
    requestAnimationFrame(animation);
  }

  isVisible() { return !document.hidden && this.map.clientWidth > 0; }

  wallTime(now) { return this.wallOffset === undefined ? Date.now() : now + this.wallOffset; }

  pauseAt(now) {
    // Keep absolute handoff and review deadlines current while the animation clock is paused.
    this.previous = now;
    this.motion.time = Math.max(this.motion.time, this.wallTime(now));
  }

  renderSafely(draw) {
    if (this.renderFailed) return;
    try { draw(); }
    catch (error) { this.reportRenderFailure(error); }
  }

  reportRenderFailure(error) {
    this.renderFailed = true;
    clearInterval(this.fallbackClock);
    console.error('Office could not draw', error);
    window.dispatchEvent(new Event('office:render-failed'));
  }

  resize() {
    if (!this.isVisible()) return;
    const compact = this.compact();
    if (compact === this.motion.layout.compact) return;
    this.motion.resize(compact);
    this.art.resize(this.motion.layout);
    this.placeTargets();
  }

  button(person, actor) {
    const target = document.createElement('button');
    target.type = 'button';
    target.className = actor ? 'target person-target' : 'target desk-target';
    target.dataset.id = person.id;
    if (actor) target.tabIndex = -1;
    target.addEventListener('click', () => this.openDesk(person.id, actor ? this.targets.get(person.id).desk : target));
    return target;
  }

  sync(snapshot, people) {
    if (Number.isFinite(snapshot.serverNow)) this.wallOffset = snapshot.serverNow - performance.now();
    this.people = people.filter(person => Number.isInteger(person.seat) && person.seat >= 0 && person.seat < 8);
    if (!this.hotspots) {
      this.motion.sync(snapshot, this.people);
      return;
    }
    const active = new Set(this.people.map(person => person.id));
    for (const [id, targets] of this.targets) {
      if (active.has(id)) continue;
      targets.desk.remove();
      targets.actor.remove();
      this.targets.delete(id);
    }
    for (const person of this.people) {
      if (!this.targets.has(person.id)) {
        const desk = this.button(person, false);
        const actor = this.button(person, true);
        this.targets.set(person.id, { desk, actor });
        this.hotspots.append(desk, actor);
      }
      const { desk, actor } = this.targets.get(person.id);
      desk.title = `${person.name} · ${person.task || person.role}`;
      desk.setAttribute('aria-label', `Open ${person.name}'s desk`);
      actor.title = `${person.name} · ${person.status}`;
      actor.setAttribute('aria-label', `Open ${person.name}'s work`);
    }
    this.motion.sync(snapshot, this.people);
    this.placeTargets();
  }

  position(node, x, y, width, height) {
    const { cols, rows } = this.motion.layout;
    node.style.left = `${100 * x / cols}%`;
    node.style.top = `${100 * y / rows}%`;
    node.style.width = `${100 * width / cols}%`;
    node.style.height = `${100 * height / rows}%`;
  }

  placeTargets() {
    if (!this.hotspots) return;
    const { room, desks } = this.motion.layout;
    this.position(this.codex, room.x, room.y, room.w - 1, room.h - 1);
    for (const person of this.people) {
      const d = desks[person.seat];
      this.position(this.targets.get(person.id).desk, d.x, d.y, d.w, 2.45);
    }
    this.placePeople();
  }

  placePeople() {
    if (!this.hotspots) return;
    const lead = this.motion.lead;
    this.position(this.codexActor, lead.x + .5 - 10 / tile, lead.y + .5 - 14 / tile, 20 / tile, 32 / tile);
    for (const [id, targets] of this.targets) {
      const actor = this.motion.actors.get(id);
      if (actor) {
        targets.actor.hidden = actor.action === 'arrival-queued';
        this.position(targets.actor, actor.x + .5 - 10 / tile, actor.y + .5 - 14 / tile, 20 / tile, 33 / tile);
      }
    }
  }
}
