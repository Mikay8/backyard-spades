// Table talk — the family's reactive yells. Speech bubbles pop up on big
// events only: a save, a steal, a cut ace, the Ace of spades, a zero in
// danger, saved, or busted, and the end of a deal. Nobody talks while
// promises are being made, and routine rounds stay quiet. Plain language only:
// the old Spades words stay in the "Know Spades?" box, never in a yell.
// Detection lives in src/engine/talk.ts; this file is just the words.

export type TalkTrigger =
  | 'save'
  | 'steal'
  | 'stealYou'
  | 'cutAce'
  | 'cutAceYou'
  | 'aceSpades'
  | 'aceSpadesYou'
  | 'zeroDanger'
  | 'zeroDangerYou'
  | 'zeroBusted'
  | 'zeroBustedYou'
  | 'zeroSaved'
  | 'zeroSavedYou'
  | 'blindZeroDanger'
  | 'blindZeroDangerYou'
  | 'blindZeroBusted'
  | 'blindZeroBustedYou'
  | 'blindZeroSaved'
  | 'blindZeroSavedYou'
  | 'blindZeroMade'
  | 'dealMade'
  | 'dealMissedClose'
  | 'dealMissed'
  | 'zeroMade'
  | 'oppDealMade'
  | 'oppDealMissed';

export const TALK_TRIGGERS: TalkTrigger[] = [
  'save',
  'steal',
  'stealYou',
  'cutAce',
  'cutAceYou',
  'aceSpades',
  'aceSpadesYou',
  'zeroDanger',
  'zeroDangerYou',
  'zeroBusted',
  'zeroBustedYou',
  'zeroSaved',
  'zeroSavedYou',
  'blindZeroDanger',
  'blindZeroDangerYou',
  'blindZeroBusted',
  'blindZeroBustedYou',
  'blindZeroSaved',
  'blindZeroSavedYou',
  'blindZeroMade',
  'dealMade',
  'dealMissedClose',
  'dealMissed',
  'zeroMade',
  'oppDealMade',
  'oppDealMissed',
];

type LineBank = Partial<Record<TalkTrigger, string[]>>;

/** Fallback lines for any seat, so every trigger always has words. */
const GENERIC: Record<TalkTrigger, string[]> = {
  save: ['Got it — that round is ours.', 'Covered. I’ve got you.'],
  steal: ['Sorry — I had to take that one.', 'Oops, that one was yours. My bad.'],
  stealYou: ['Hey, that was mine! …Fine, take it.', 'You took my round. I see how it is.'],
  cutAce: ['Cut! That ace is mine.', 'Spade beats ace. Sorry!'],
  cutAceYou: ['You cut that ace! Beautiful.', 'That ace never stood a chance.'],
  aceSpades: ['Ace of spades. Top card, baby.', 'The big one. Mine.'],
  aceSpadesYou: ['Ace of spades! Nothing beats that.', 'The top card — well played.'],
  zeroDanger: ['No no no — don’t make me win!', 'Careful… I’m winning this round.'],
  zeroDangerYou: ['Careful — you’re winning that round!', 'Watch out, that round is yours right now.'],
  zeroBusted: ['No! I won a round. Zero is gone.', 'That’s my zero ruined. Ouch.'],
  zeroBustedYou: ['Oh no — your zero is gone.', 'You won one. Zero is over, sadly.'],
  zeroSaved: ['Phew! Zero lives. Thank you!', 'Saved! Still on zero.'],
  zeroSavedYou: ['Got you — your zero lives!', 'Covered you. Zero is safe.'],
  blindZeroDanger: ['Blind zero — and I’m winning?! No!', 'I promised blind! Don’t make me win!'],
  blindZeroDangerYou: ['Careful — your blind zero is winning!', 'Watch out! That round is yours!'],
  blindZeroBusted: ['Blind zero, busted. That stings double.', 'Won a round. My blind zero is gone.'],
  blindZeroBustedYou: ['Your blind zero is gone. Ouch, double.', 'You won one — blind zero over.'],
  blindZeroSaved: ['Saved! My blind zero lives!', 'Phew! Blind zero still alive!'],
  blindZeroSavedYou: ['Got you — blind zero lives!', 'Covered! Your blind zero is safe!'],
  blindZeroMade: ['Blind zero, clean! Plus two hundred!', 'Promised blind, won none. Perfect!'],
  dealMade: ['We made it. Good deal.', 'Promise kept. That’s the way.'],
  dealMissedClose: ['Missed by one. So close.', 'One round short. Argh.'],
  dealMissed: ['That deal got away from us.', 'Not our deal. Next one is ours.'],
  zeroMade: ['Zero, clean! Plus a hundred.', 'Not one round won. Perfect zero.'],
  oppDealMade: ['We made ours. Good deal.', 'Promise kept over here.'],
  oppDealMissed: ['We missed ours. Fair enough.', 'That deal slipped away.'],
};

/** Each character's own voice, written from their quirk and styles. */
const VOICES: Record<string, LineBank> = {
  grandma: {
    save: ['I left that one for you, baby.', 'There you go. I’ve got you covered.'],
    steal: ['Oh, sorry baby — was that yours?', 'Forgive me, I misread that.'],
    stealYou: ['Take it, baby. I don’t mind.'],
    cutAce: ['Oh! My little spade took that ace.'],
    cutAceYou: ['You took that ace, baby! Lovely.'],
    aceSpades: ['The big spade. I kept it safe.'],
    aceSpadesYou: ['The ace of spades, baby! Well done.'],
    zeroDanger: ['Oh dear. I’m winning this one.'],
    zeroDangerYou: ['Careful, baby — that round is yours.'],
    zeroBusted: ['Oh no. I won a round. My zero is gone.'],
    zeroBustedYou: ['Oh, baby. Your zero is gone.'],
    zeroSaved: ['Phew. I’m still on zero. Thank you.'],
    zeroSavedYou: ['Got you, baby. Your zero is safe.'],
    dealMade: ['We did it! Steady wins, baby.'],
    dealMissedClose: ['Missed by one. So close, baby.'],
    dealMissed: ['That one got away. Next deal, baby.'],
    zeroMade: ['Zero, clean! I did it.'],
    oppDealMade: ['We made ours, dears.'],
    oppDealMissed: ['We missed ours. That’s alright.'],
  },
  derek: {
    save: ['Got you! Told y’all I had it.', 'To the rescue. Again.'],
    steal: ['My bad, my bad — I HAD to take it.', 'Sorry! I saw a win and took it.'],
    stealYou: ['Hey! That was my round! …Respect.'],
    cutAce: ['Cut that ace! I don’t play.'],
    cutAceYou: ['You cut that ace! That’s my partner!'],
    aceSpades: ['Ace of spades. I brought the big one.'],
    aceSpadesYou: ['Ace of spades! I taught you well.'],
    zeroDanger: ['No no — I can’t win this one!'],
    zeroDangerYou: ['Watch out — you’re winning that round!'],
    zeroBusted: ['I won a round. Zero is DONE. Ugh.'],
    zeroBustedYou: ['Your zero just died. I felt that.'],
    zeroSaved: ['Phew! My zero lives!'],
    zeroSavedYou: ['I covered you. Zero lives, baby.'],
    dealMade: ['Told y’all! Promise kept. I deliver.'],
    dealMissedClose: ['By ONE? I’m sick about it.'],
    dealMissed: ['That deal was not my fault. Mostly.'],
    zeroMade: ['Zero, clean! I did the quiet thing.'],
    oppDealMade: ['We made ours. Did it again.'],
    oppDealMissed: ['We missed. I’ll fix it next deal.'],
  },
  sandra: {
    save: ['Covered. That’s the safe play.', 'Taken. The count approved.'],
    steal: ['Apologies. The count said take it.', 'Sorry. Safer to take that one.'],
    stealYou: ['You took mine. Noted. Moving on.'],
    cutAce: ['Ace cut. I counted that spade.'],
    cutAceYou: ['Ace cut. Well counted.'],
    aceSpades: ['Ace of spades. Accounted for.'],
    aceSpadesYou: ['Top card. Well played.'],
    zeroDanger: ['I am winning this round. That is a problem.'],
    zeroDangerYou: ['Careful. You lead this round.'],
    zeroBusted: ['One round won. Zero is over. Noted.'],
    zeroBustedYou: ['Your zero is over. One round did it.'],
    zeroSaved: ['Covered. Zero intact. Thank you.'],
    zeroSavedYou: ['Covered. Your zero is intact.'],
    dealMade: ['As calculated. Good deal.'],
    dealMissedClose: ['Missed by one. The count was close.'],
    dealMissed: ['Missed. I will recount next deal.'],
    zeroMade: ['Zero, clean. Counted perfectly.'],
    oppDealMade: ['Made. As calculated.'],
    oppDealMissed: ['Missed. Recounting next deal.'],
  },
  mikayla: {
    save: ['SLAM. I got you, I got you.', 'Got it! I cover loud.'],
    steal: ['Oops — too strong. My bad!', 'Sorry! I slammed too hard.'],
    stealYou: ['You took my round?! …Okay, respect.'],
    cutAce: ['BOOM. Ace cut. My style.'],
    cutAceYou: ['You cut that ace! I’m proud.'],
    aceSpades: ['ACE OF SPADES. I brought thunder.'],
    aceSpadesYou: ['Ace of spades! Thunder from you!'],
    zeroDanger: ['No no no — I can’t win this!'],
    zeroDangerYou: ['Watch out! That round is yours right now!'],
    zeroBusted: ['I won one. Zero is gone. PAIN.'],
    zeroBustedYou: ['Your zero! Gone! I feel it.'],
    zeroSaved: ['PHEW. Zero lives! Thank you!'],
    zeroSavedYou: ['I saved your zero! LET’S GO.'],
    dealMade: ['LET’S GO! Promise kept!', 'Deal made! That’s how it’s done!'],
    dealMissedClose: ['BY ONE?! I’m pacing the yard.'],
    dealMissed: ['That deal hurt. Next one, we slam.'],
    zeroMade: ['ZERO, CLEAN! I stayed quiet!'],
    oppDealMade: ['Made it! I deliver!'],
    oppDealMissed: ['Missed it. I’ll slam next deal.'],
  },
  milo: {
    // Milo is a cat: Meow and Meow Meow for good moments, Hiss for bad ones.
    save: ['Meow Meow', 'Meow'],
    steal: ['Meow'],
    stealYou: ['Hiss'],
    cutAce: ['Meow Meow'],
    cutAceYou: ['Meow Meow'],
    aceSpades: ['Meow'],
    aceSpadesYou: ['Meow Meow'],
    zeroDanger: ['Hiss'],
    zeroDangerYou: ['Meow'],
    zeroBusted: ['Hiss'],
    zeroBustedYou: ['Hiss'],
    zeroSaved: ['Meow Meow'],
    zeroSavedYou: ['Meow Meow'],
    blindZeroDanger: ['Hiss'],
    blindZeroDangerYou: ['Meow'],
    blindZeroBusted: ['Hiss'],
    blindZeroBustedYou: ['Hiss'],
    blindZeroSaved: ['Meow Meow'],
    blindZeroSavedYou: ['Meow Meow'],
    blindZeroMade: ['Meow Meow'],
    dealMade: ['Meow Meow', 'Meow'],
    dealMissedClose: ['Hiss'],
    dealMissed: ['Hiss'],
    zeroMade: ['Meow Meow'],
    oppDealMade: ['Meow'],
    oppDealMissed: ['Hiss'],
  },
  kendall: {
    save: ['I got you. Play your card.', 'Covered. I’m here.'],
    steal: ['Sorry! Force of habit.', 'Oops, I took yours. Sorry, sweetheart.'],
    stealYou: ['Take it. I don’t mind.'],
    cutAce: ['Cut that ace. I protect this table.'],
    cutAceYou: ['You cut that ace! I’m proud.'],
    aceSpades: ['Ace of spades. I kept it safe.'],
    aceSpadesYou: ['Ace of spades, sweetheart! Well done.'],
    zeroDanger: ['Oh no. I’m winning this round.'],
    zeroDangerYou: ['Careful — that round is yours.'],
    zeroBusted: ['I won one. Zero is gone, sadly.'],
    zeroBustedYou: ['Oh, sweetheart. Your zero is gone.'],
    zeroSaved: ['Phew. My zero lives. Thank you.'],
    zeroSavedYou: ['Got you. Your zero is safe.'],
    dealMade: ['See? I cover. Every time.', 'Promise kept. Good deal.'],
    dealMissedClose: ['Missed by one. So close, sweetheart.'],
    dealMissed: ['That deal got away. Next one.'],
    zeroMade: ['Zero, clean! I did it quietly.'],
    oppDealMade: ['We made ours, sweetheart.'],
    oppDealMissed: ['We missed ours. Next deal.'],
  },
  carol: {
    save: ['One more. Just one. Then we stop.', 'Covered. That’s enough now.'],
    steal: ['Hm. That one was extra. Sorry.', 'Sorry. I took one too many.'],
    stealYou: ['Take it. I hate extras anyway.'],
    cutAce: ['Ace cut. Clean and tidy.'],
    cutAceYou: ['Ace cut. Tidy work.'],
    aceSpades: ['Ace of spades. I saved it for this.'],
    aceSpadesYou: ['Top card. I approve.'],
    zeroDanger: ['Hm. I’m winning this round. Bad.'],
    zeroDangerYou: ['Careful. That round is yours right now.'],
    zeroBusted: ['I won one. Zero is over.'],
    zeroBustedYou: ['Your zero is over. One round did it.'],
    zeroSaved: ['Covered. Zero intact. Good.'],
    zeroSavedYou: ['Got you. Zero stays clean.'],
    dealMade: ['Won by a little. Perfect.', 'Promise kept. No extras wasted.'],
    dealMissedClose: ['Missed by one. I’ll be quiet about it.'],
    dealMissed: ['Missed. I’ll tidy up next deal.'],
    zeroMade: ['Zero, clean. My favorite score.'],
    oppDealMade: ['Made ours. By a little. Perfect.'],
    oppDealMissed: ['Missed ours. Next deal.'],
  },
  mae: {
    save: ['WHEEE — got it, got it!', 'Saved it! To the rescue!'],
    steal: ['Oops. Big oops. Still fun?', 'Sorry! I got excited!'],
    stealYou: ['Take it! I have more chaos coming!'],
    cutAce: ['CUT! I cut that ace!'],
    cutAceYou: ['You cut that ace! I’m screaming!'],
    aceSpades: ['ACE OF SPADES! I brought the boom!'],
    aceSpadesYou: ['Ace of spades! I’m SO proud!'],
    zeroDanger: ['No no no! I can’t win this!'],
    zeroDangerYou: ['Careful! That round is yours!'],
    zeroBusted: ['I won one! Zero go boom.'],
    zeroBustedYou: ['Your zero! Gone! I’m sad!'],
    zeroSaved: ['PHEW! Zero lives! I live!'],
    zeroSavedYou: ['I saved your zero! WHEEE!'],
    dealMade: ['HUGE win! Did you SEE that?!', 'Deal made! I’m thrilled!'],
    dealMissedClose: ['By ONE?! I’m on the floor.'],
    dealMissed: ['Big miss. I’ll swing again.'],
    zeroMade: ['ZERO, CLEAN! I did the dare!'],
    oppDealMade: ['Made it! Let’s celebrate!'],
    oppDealMissed: ['Missed it! I swing next deal!'],
  },
  grandpa: {
    save: ['There. Exactly where I wanted it.', 'Covered. I saw it coming.'],
    steal: ['Hm? Oh. That was yours? …Sorry.', 'I took that one. Old habits.'],
    stealYou: ['Take it. I’ve seen worse.'],
    cutAce: ['Ace cut. I planned that Tuesday.'],
    cutAceYou: ['Ace cut. I taught you that.'],
    aceSpades: ['Ace of spades. I kept it for this.'],
    aceSpadesYou: ['Ace of spades. Nicely done.'],
    zeroDanger: ['Hm. I’m winning this round.'],
    zeroDangerYou: ['Careful. That round is yours.'],
    zeroBusted: ['I won one. Zero is gone.'],
    zeroBustedYou: ['Your zero is gone. That hurts.'],
    zeroSaved: ['Covered. Zero lives. As planned.'],
    zeroSavedYou: ['Got you. Zero lives. As planned.'],
    dealMade: ['Old pro still got it. Good deal.', 'Promise kept. Good.'],
    dealMissedClose: ['Missed by one. Hmph.'],
    dealMissed: ['That deal got away. I’ll adjust.'],
    zeroMade: ['Zero, clean. Did it again.'],
    oppDealMade: ['Made ours. Old pro delivers.'],
    oppDealMissed: ['Missed ours. I’ll adjust.'],
  },
  nbrL: {
    cutAce: ['Cut that ace, neighbor. I had to.'],
    aceSpades: ['Ace of spades! I brought it over the fence.'],
    zeroDanger: ['No no — I can’t win this one!'],
    zeroBusted: ['I won one. Zero is gone. Dang.'],
    zeroSaved: ['Phew! Thanks, Rita. Zero lives!'],
    oppDealMade: ['We made ours, neighbor. Good deal.'],
    oppDealMissed: ['We missed ours. Fair and square.'],
  },
  nbrR: {
    cutAce: ['Ace cut! I saw it coming.'],
    aceSpades: ['Ace of spades! I kept the big one.'],
    zeroDanger: ['No no no — I can’t win this!'],
    zeroBusted: ['I won one. Zero is gone. Ouch.'],
    zeroSaved: ['Saved! My zero lives. Thanks, partner!'],
    oppDealMade: ['We made ours. I’m pleased.'],
    oppDealMissed: ['We missed ours. Next deal, neighbor.'],
  },
  nbr3: {
    cutAce: ['Ace cut! I had that spade ready.'],
    aceSpades: ['Ace of spades! I brought the big one.'],
    zeroDanger: ['No no — I can’t win this one!'],
    zeroBusted: ['I won one. Zero is gone. Dang.'],
    zeroSaved: ['Phew! My zero lives. Thank you!'],
    oppDealMade: ['We made ours. I’m pleased.'],
    oppDealMissed: ['We missed ours. Next deal, neighbor.'],
  },
  nbr4: {
    cutAce: ['Ace cut! I saw it coming.'],
    aceSpades: ['Ace of spades! I kept the big one.'],
    zeroDanger: ['No no no — I can’t win this!'],
    zeroBusted: ['I won one. Zero is gone. Ouch.'],
    zeroSaved: ['Saved! My zero lives. Thanks!'],
    oppDealMade: ['We made ours. I’m pleased.'],
    oppDealMissed: ['We missed ours. Next deal, neighbor.'],
  },
};

/** Lines for a cast member and trigger (their voice, else the fallback). */
export const talkLines = (castId: string, trigger: TalkTrigger): string[] =>
  VOICES[castId]?.[trigger] ?? GENERIC[trigger];

/** Chemistry lines — personal yells a partner earns at Getting Along or
 *  better. They nod to your history together instead of just the moment.
 *  Partner voices only (opponents never build chemistry with you). */
const CHEMISTRY_VOICES: Record<string, Partial<Record<TalkTrigger, string[]>>> = {
  grandma: {
    save: ['Saved you, dear. Like always.', 'I’ve got you. Every time.'],
    zeroSavedYou: ['Your zero is safe, sweetheart.', 'Not on my watch, dear.'],
    dealMade: ['We did it again, dear.', 'Another one for our scrapbook.'],
  },
  derek: {
    save: ['Got you! That’s what I do.', 'You knew I had that. I knew too.'],
    zeroSavedYou: ['Zero saved! We planned that.', 'I saw it coming. Covered you.'],
    dealMade: ['We’re getting good at this!', 'That’s the team right there!'],
  },
  sandra: {
    save: ['Covered. We’ve done this before.', 'Right on cue, partner.'],
    zeroSavedYou: ['Zero safe. I read that one early.', 'Handled. That’s teamwork.'],
    dealMade: ['Made it. Smooth as ever.', 'We keep doing this. Love it.'],
  },
  mikayla: {
    save: ['Saved! Did you see that coming?', 'I had a feeling. Nailed it!'],
    zeroSavedYou: ['Your zero lives! Teamwork!', 'Covered you — no thanks needed!'],
    dealMade: ['We made it! Again!', 'Best team at this table!'],
  },
  milo: {
    save: ['Meow Meow'],
    zeroSavedYou: ['Meow Meow'],
    dealMade: ['Meow'],
  },
  kendall: {
    save: ['There. I’ve got it handled.', 'Saved you, honey. As always.'],
    zeroSavedYou: ['Your zero is safe, sweetie.', 'I saw that coming a mile off.'],
    dealMade: ['We made it, honey. Proud of us.', 'Another deal in the books.'],
  },
  carol: {
    save: ['Got it. That’s the job.', 'Saved. You can count on me.'],
    zeroSavedYou: ['Zero’s safe. I handled it.', 'Took that off you. No problem.'],
    dealMade: ['Made it. Steady as she goes.', 'That’s how we do it.'],
  },
  mae: {
    save: ['Saved you, darling!', 'To the rescue, again!'],
    zeroSavedYou: ['Your zero lives, darling!', 'Covered! Aren’t we a pair?'],
    dealMade: ['We made it, darling!', 'Another win for the dream team!'],
  },
  grandpa: {
    save: ['Saved. Seen that play before.', 'Covered you. Old habit.'],
    zeroSavedYou: ['Zero safe. Read it early.', 'Took it off you. That’s the job.'],
    dealMade: ['Made it. Like clockwork.', 'We play well together, kid.'],
  },
};

/** Personal lines a partner adds at Getting Along or better ([] otherwise). */
export const chemistryLines = (castId: string, trigger: TalkTrigger): string[] =>
  CHEMISTRY_VOICES[castId]?.[trigger] ?? [];

/** Every partner id with chemistry lines (for tests). */
export const CHEMISTRY_CAST_IDS = Object.keys(CHEMISTRY_VOICES);

/** Every cast id with a voice bank (partners + neighbours). */
export const TALK_CAST_IDS = Object.keys(VOICES);
