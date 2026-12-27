/* The follow-up questions as a chat. One reactive object holds the whole
   conversation; components only read it and call its methods, so the thread,
   the quick-reply buttons, and the "Going into your prompt" list can never
   disagree with each other. */
import { ms } from './motion.js';

let nextId = 1;
export const GOAL_MAX = 200;
/* You pick (AGT-101): the answer when the person hands a question to their AI. It travels like a
   typed answer; the phone skips it where it would be mistaken for a fact about them. */
export const HANDOFF = 'You pick: choose what makes sense here and tell me what you chose';

class ChatSession {
  title = $state('');
  need = $state('');
  plan = $state('');
  questions = $state([]);   // [{ question, choices }]
  answers = $state([]);     // per question: null = not asked yet, '' = skipped, text = answer
  tapped = $state([]);      // per question: true when the answer was a suggested option, not typed
  messages = $state([]);    // [{ id, from: 'ai' | 'me', text, q, kind }]; kind 'q' = a question (bold), 'help' = a helper line (small and gray)
  current = $state(-1);     // question being asked; questions.length when all are done
  typing = $state(false);   // the "..." bubble before the next question
  busy = $state(false);     // a prompt is being written
  /* 📌 From your context (Build 4): a question may carry pin { text, full, title }. The answer starts in the box:
     one tap takes it, or tap the words to change them. Nothing counts until it's sent. */
  pin = $derived(this.questions[this.current]?.pin || null);
  draft = $state('');       // the typed answer in the card's box (ChatBuilder), so the dock's Next can send it (B3)

  done = $derived(this.questions.length > 0 && this.current >= this.questions.length);
  /* What the person has told us so far, in question order, for the live summary. */
  brief = $derived(
    this.questions
      .map((q, i) => ({ i, question: q.question, answer: this.answers[i], tapped: !!this.tapped[i] }))
      .filter((a) => a.answer)
  );

  onFinish = null;          // set by app.js: (answers, quick) => write the prompt
  #timer = 0;

  /* Clarity mirror (AGT-13, v2.1.29): the Read step's one-line goal shows as
     "Your goal: ..." with Edit. Your edit goes to the writer as the confirmed goal. */
  readGoal = $state('');   // what the Read step said; saving it unchanged or empty goes back to it
  goalEdited = $state(false);

  setGoal(text) {
    const t = String(text || '').replace(/\s+/g, ' ').trim().slice(0, GOAL_MAX);
    if (!t || t === this.readGoal) { this.need = this.readGoal; this.goalEdited = false; return; }
    this.need = t;
    this.goalEdited = true;
  }

  start(intake, plan) {
    this.reset();
    this.title = intake.title || "Let's get the details right";
    this.need = this.readGoal = intake.need || '';
    this.goalEdited = false;
    this.plan = plan || '';
    this.questions = intake.questions;
    this.answers = intake.questions.map(() => null);
    this.tapped = intake.questions.map(() => false);
    this.#say('ai', 'Got it. ' + (intake.questions.length === 1 ? 'One quick question' : intake.questions.length + ' quick questions') + ' so your prompt gets it right. Tap an answer, type your own, or skip.', null, 'help');
    this.#ask(0);
  }

  reset() {
    clearTimeout(this.#timer);
    this.title = this.need = this.plan = this.readGoal = '';
    this.goalEdited = false;
    this.questions = []; this.answers = []; this.tapped = []; this.messages = [];
    this.current = -1; this.typing = false; this.draft = '';
  }

  /* tapped: the answer came from a suggested option. Those are often only close,
     so the writer is told to trust the raw thoughts over them. */
  reply(text, tapped = false) {
    const t = String(text || '').trim();
    if (!t || this.typing || this.current < 0 || this.done) return;
    this.answers[this.current] = t;
    this.tapped[this.current] = !!tapped;
    this.#say('me', t, this.current);
    this.#ask(this.#nextOpen());
  }

  skip() {
    if (this.typing || this.current < 0 || this.done) return;
    this.answers[this.current] = '';
    this.tapped[this.current] = false;
    this.#say('me', 'Skip', this.current);
    this.#ask(this.#nextOpen());
  }

  /* You pick (AGT-101): not a skip, the prompt asks the AI to choose and say what it chose. */
  handOff() {
    if (this.typing || this.current < 0 || this.done) return;
    this.answers[this.current] = HANDOFF;
    this.tapped[this.current] = false;
    this.#say('me', 'You pick', this.current);
    this.#ask(this.#nextOpen());
  }

  /* Tap an earlier answer to change it: that question is asked again. */
  edit(i) {
    if (this.busy || i == null || i < 0 || i >= this.questions.length) return;
    clearTimeout(this.#timer);
    this.typing = false;
    this.current = i;
    this.#say('ai', 'Sure, let\'s change that.', null, 'help');
    this.#say('ai', this.questions[i].question, i, 'q');
  }

  finish(quick) {
    if (this.busy || !this.onFinish) return;
    const answers = this.questions.map((q, i) => ({ question: q.question, answer: this.answers[i] || '', tapped: !!(this.answers[i] && this.tapped[i]), ...(q.pin && q.pin.full && this.answers[i] === q.pin.text ? { fromContext: true } : {}) }));
    this.onFinish(answers, !!quick);
  }

  /* B3 shapeshifting dock: the question Next moves on to (the first one still open after this one), or -1
     when this is the last, so Next writes the prompt. */
  get upNext() {
    if (this.current < 0 || this.done) return -1;
    return this.answers.findIndex((a, k) => a === null && k !== this.current);
  }

  /* The dock's Next: sends what you typed in the card's box, or skips this question, then asks the next one.
     On the last question (or once all are answered) it writes the prompt with what you gave. */
  next() {
    if (this.busy || this.typing) return;
    if (this.done) { this.finish(false); return; }
    if (this.current < 0) return;
    const last = this.upNext === -1, typed = this.draft.trim();
    if (typed) { this.draft = ''; this.reply(typed); } else this.skip();
    if (last) this.finish(false);
  }

  #nextOpen() {
    const i = this.answers.findIndex((a) => a === null);
    return i === -1 ? this.questions.length : i;
  }

  #ask(i) {
    clearTimeout(this.#timer);
    if (this.pin && this.draft.trim() === this.pin.text) this.draft = '';   /* an answer you didn't take never follows you to the next question */
    this.current = i;
    this.typing = true;
    this.#timer = setTimeout(() => {
      this.typing = false;
      if (i >= this.questions.length) {
        const n = this.answers.filter((a, k) => a && this.tapped[k]).length;
        this.#say('ai', n
          ? 'That\'s everything I need. Quick check: you tapped ' + (n === 1 ? 'a suggested answer' : n + ' suggested answers') + '. If one is only close, tap it below and say it your way. Otherwise, tap Write my prompt.'
          : 'That\'s everything I need. Tap Write my prompt when you\'re ready, or tap any answer to change it.', null, 'help');
      }
      else {
        this.#say('ai', this.questions[i].question, i, 'q');
        const pin = this.questions[i].pin;
        if (pin && !this.draft) this.draft = pin.full ? pin.text : pin.text + ' ';
      }
    }, ms(450));
  }

  #say(from, text, q = null, kind = '') {
    this.messages.push({ id: nextId++, from, text, q, kind });
  }
}

export const chat = new ChatSession();
