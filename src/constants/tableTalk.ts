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
    save: ['I left that one for you, baby.', 'There you go. Grandma covers.'],
    steal: ['Oh, sorry baby — was that yours?', 'Forgive Grandma, I misread that.'],
    stealYou: ['Take it, baby. Grandma doesn’t mind.'],
    cutAce: ['Oh! My little spade took that ace.'],
    cutAceYou: ['You took that ace, baby! Lovely.'],
    aceSpades: ['The big spade. Grandma kept it safe.'],
    aceSpadesYou: ['The ace of spades, baby! Well done.'],
    zeroDanger: ['Oh dear. Grandma is winning this one.'],
    zeroDangerYou: ['Careful, baby — that round is yours.'],
    zeroBusted: ['Oh no. Grandma won a round. Zero is gone.'],
    zeroBustedYou: ['Oh, baby. Your zero is gone.'],
    zeroSaved: ['Phew. Grandma is still on zero. Thank you.'],
    zeroSavedYou: ['Got you, baby. Your zero is safe.'],
    dealMade: ['We did it! Steady wins, baby.'],
    dealMissedClose: ['Missed by one. So close, baby.'],
    dealMissed: ['That one got away. Next deal, baby.'],
    zeroMade: ['Zero, clean! Grandma did it.'],
    oppDealMade: ['We made ours, dears.'],
    oppDealMissed: ['We missed ours. That’s alright.'],
  },
  dre: {
    save: ['Got you! Told y’all I had it.', 'Dre to the rescue. Again.'],
    steal: ['My bad, my bad — I HAD to take it.', 'Sorry! Dre saw a win and took it.'],
    stealYou: ['Hey! That was Dre’s round! …Respect.'],
    cutAce: ['Cut that ace! Dre don’t play.'],
    cutAceYou: ['You cut that ace! That’s my partner!'],
    aceSpades: ['Ace of spades. Dre brought the big one.'],
    aceSpadesYou: ['Ace of spades! Dre taught you well.'],
    zeroDanger: ['No no — Dre can’t win this one!'],
    zeroDangerYou: ['Watch out — you’re winning that round!'],
    zeroBusted: ['Dre won a round. Zero is DONE. Ugh.'],
    zeroBustedYou: ['Your zero just died. Dre felt that.'],
    zeroSaved: ['Phew! Dre’s zero lives!'],
    zeroSavedYou: ['Dre covered you. Zero lives, baby.'],
    dealMade: ['Told y’all! Promise kept. Dre delivers.'],
    dealMissedClose: ['By ONE? Dre is sick about it.'],
    dealMissed: ['That deal was not Dre’s fault. Mostly.'],
    zeroMade: ['Zero, clean! Dre did the quiet thing.'],
    oppDealMade: ['We made ours. Dre does it again.'],
    oppDealMissed: ['We missed. Dre will fix it next deal.'],
  },
  marcus: {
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
  theo: {
    save: ['SLAM. I got you, I got you.', 'Got it! Theo covers loud.'],
    steal: ['Oops — too strong. My bad!', 'Sorry! Theo slammed too hard.'],
    stealYou: ['You took Theo’s round?! …Okay, respect.'],
    cutAce: ['BOOM. Ace cut. Theo style.'],
    cutAceYou: ['You cut that ace! Theo is proud.'],
    aceSpades: ['ACE OF SPADES. Theo brought thunder.'],
    aceSpadesYou: ['Ace of spades! Thunder from you!'],
    zeroDanger: ['No no no — Theo can’t win this!'],
    zeroDangerYou: ['Watch out! That round is yours right now!'],
    zeroBusted: ['Theo won one. Zero is gone. PAIN.'],
    zeroBustedYou: ['Your zero! Gone! Theo feels it.'],
    zeroSaved: ['PHEW. Zero lives! Thank you!'],
    zeroSavedYou: ['Theo saved your zero! LET’S GO.'],
    dealMade: ['LET’S GO! Promise kept!', 'Deal made! That’s how it’s done!'],
    dealMissedClose: ['BY ONE?! Theo is pacing the yard.'],
    dealMissed: ['That deal hurt. Next one, we slam.'],
    zeroMade: ['ZERO, CLEAN! Theo stayed quiet!'],
    oppDealMade: ['Made it! Theo delivers!'],
    oppDealMissed: ['Missed it. Theo will slam next deal.'],
  },
  june: {
    save: ['Take it, take it — not for me!', 'Covered! June helped. Shocking.'],
    steal: ['No! I didn’t want that one!', 'Sorry! June took it by accident.'],
    stealYou: ['Take it! June didn’t want it anyway.'],
    cutAce: ['Cut! June did that? June did that.'],
    cutAceYou: ['You cut that ace! June cheers.'],
    aceSpades: ['Ace of spades. June kept the big one.'],
    aceSpadesYou: ['Ace of spades! June is impressed.'],
    zeroDanger: ['No no no — don’t make me win!', 'June is winning. This is bad. Very bad.'],
    zeroDangerYou: ['Careful! You’re winning that round!'],
    zeroBusted: ['June won a round. Zero is ruined.'],
    zeroBustedYou: ['Your zero is gone. June mourns it.'],
    zeroSaved: ['Phew! June’s zero lives!', 'Saved! Still zero. June breathes.'],
    zeroSavedYou: ['Got you! Your zero lives!'],
    dealMade: ['We made it! June is delighted.'],
    dealMissedClose: ['Missed by one. June is dramatic about it.'],
    dealMissed: ['That deal got away. June sighs.'],
    zeroMade: ['Zero AND the win? Beautiful.', 'Clean zero! June’s favorite thing.'],
    oppDealMade: ['We made ours! June celebrates.'],
    oppDealMissed: ['We missed ours. June sighs loudly.'],
  },
  mom: {
    save: ['I got you. Play your card.', 'Covered, baby. Mama’s here.'],
    steal: ['Sorry! Force of habit, baby.', 'Oops, Mama took yours. Sorry, sweetheart.'],
    stealYou: ['Take it, baby. Mama doesn’t mind.'],
    cutAce: ['Cut that ace. Mama protects this house.'],
    cutAceYou: ['You cut that ace! Mama is proud.'],
    aceSpades: ['Ace of spades. Mama kept it safe.'],
    aceSpadesYou: ['Ace of spades, sweetheart! Well done.'],
    zeroDanger: ['Oh no. Mama is winning this round.'],
    zeroDangerYou: ['Careful, baby — that round is yours.'],
    zeroBusted: ['Mama won one. Zero is gone, sadly.'],
    zeroBustedYou: ['Oh, sweetheart. Your zero is gone.'],
    zeroSaved: ['Phew. Mama’s zero lives. Thank you.'],
    zeroSavedYou: ['Got you, baby. Your zero is safe.'],
    dealMade: ['See? Mama covers. Every time.', 'Promise kept. Good deal, baby.'],
    dealMissedClose: ['Missed by one. So close, sweetheart.'],
    dealMissed: ['That deal got away. Next one, baby.'],
    zeroMade: ['Zero, clean! Mama did it quietly.'],
    oppDealMade: ['We made ours, sweetheart.'],
    oppDealMissed: ['We missed ours. Next deal.'],
  },
  dad: {
    save: ['One more. Just one. Then we stop.', 'Covered. That’s enough now.'],
    steal: ['Hm. That one was extra. Sorry.', 'Sorry. Dad took one too many.'],
    stealYou: ['Take it. Dad hates extras anyway.'],
    cutAce: ['Ace cut. Clean and tidy.'],
    cutAceYou: ['Ace cut. Tidy work.'],
    aceSpades: ['Ace of spades. Dad saved it for this.'],
    aceSpadesYou: ['Top card. Dad approves.'],
    zeroDanger: ['Hm. Dad is winning this round. Bad.'],
    zeroDangerYou: ['Careful. That round is yours right now.'],
    zeroBusted: ['Dad won one. Zero is over.'],
    zeroBustedYou: ['Your zero is over. One round did it.'],
    zeroSaved: ['Covered. Zero intact. Good.'],
    zeroSavedYou: ['Got you. Zero stays clean.'],
    dealMade: ['Won by a little. Perfect.', 'Promise kept. No extras wasted.'],
    dealMissedClose: ['Missed by one. Dad is quiet about it.'],
    dealMissed: ['Missed. Dad will tidy up next deal.'],
    zeroMade: ['Zero, clean. Dad’s favorite score.'],
    oppDealMade: ['Made ours. By a little. Perfect.'],
    oppDealMissed: ['Missed ours. Next deal.'],
  },
  mae: {
    save: ['WHEEE — got it, got it!', 'Saved it! Mae to the rescue!'],
    steal: ['Oops. Big oops. Still fun?', 'Sorry! Mae got excited!'],
    stealYou: ['Take it! Mae has more chaos coming!'],
    cutAce: ['CUT! Mae cut that ace!'],
    cutAceYou: ['You cut that ace! Mae is screaming!'],
    aceSpades: ['ACE OF SPADES! Mae brought the boom!'],
    aceSpadesYou: ['Ace of spades! Mae is SO proud!'],
    zeroDanger: ['No no no! Mae can’t win this!'],
    zeroDangerYou: ['Careful! That round is yours!'],
    zeroBusted: ['Mae won one! Zero go boom.'],
    zeroBustedYou: ['Your zero! Gone! Mae is sad!'],
    zeroSaved: ['PHEW! Zero lives! Mae lives!'],
    zeroSavedYou: ['Mae saved your zero! WHEEE!'],
    dealMade: ['HUGE win! Did you SEE that?!', 'Deal made! Mae is thrilled!'],
    dealMissedClose: ['By ONE?! Mae is on the floor.'],
    dealMissed: ['Big miss. Mae will swing again.'],
    zeroMade: ['ZERO, CLEAN! Mae did the dare!'],
    oppDealMade: ['Made it! Mae celebrates!'],
    oppDealMissed: ['Missed it! Mae swings next deal!'],
  },
  bill: {
    save: ['There. Exactly where I wanted it.', 'Covered. Grandpa saw it coming.'],
    steal: ['Hm? Oh. That was yours? …Sorry.', 'Grandpa took that one. Old habits.'],
    stealYou: ['Take it. Grandpa has seen worse.'],
    cutAce: ['Ace cut. Grandpa planned that Tuesday.'],
    cutAceYou: ['Ace cut. Grandpa taught you that.'],
    aceSpades: ['Ace of spades. Grandpa kept it for this.'],
    aceSpadesYou: ['Ace of spades. Grandpa nods.'],
    zeroDanger: ['Hm. Grandpa is winning this round.'],
    zeroDangerYou: ['Careful. That round is yours.'],
    zeroBusted: ['Grandpa won one. Zero is gone.'],
    zeroBustedYou: ['Your zero is gone. Grandpa winces.'],
    zeroSaved: ['Covered. Zero lives. As planned.'],
    zeroSavedYou: ['Got you. Zero lives. As planned.'],
    dealMade: ['Old pro still got it. Good deal.', 'Promise kept. Grandpa nods.'],
    dealMissedClose: ['Missed by one. Grandpa mutters.'],
    dealMissed: ['That deal got away. Grandpa adjusts.'],
    zeroMade: ['Zero, clean. Grandpa did it again.'],
    oppDealMade: ['Made ours. Old pro delivers.'],
    oppDealMissed: ['Missed ours. Grandpa adjusts.'],
  },
  nbrL: {
    cutAce: ['Cut that ace, neighbor. Gus had to.'],
    aceSpades: ['Ace of spades! Gus brought it over the fence.'],
    zeroDanger: ['No no — Gus can’t win this one!'],
    zeroBusted: ['Gus won one. Zero is gone. Dang.'],
    zeroSaved: ['Phew! Thanks, Rita. Zero lives!'],
    oppDealMade: ['We made ours, neighbor. Good deal.'],
    oppDealMissed: ['We missed ours. Fair and square.'],
  },
  nbrR: {
    cutAce: ['Ace cut! Rita saw it coming.'],
    aceSpades: ['Ace of spades! Rita kept the big one.'],
    zeroDanger: ['No no no — Rita can’t win this!'],
    zeroBusted: ['Rita won one. Zero is gone. Ouch.'],
    zeroSaved: ['Saved! Rita’s zero lives. Thanks, Gus!'],
    oppDealMade: ['We made ours. Rita is pleased.'],
    oppDealMissed: ['We missed ours. Next deal, neighbor.'],
  },
  nbr3: {
    cutAce: ['Ace cut! Bea had that spade ready.'],
    aceSpades: ['Ace of spades! Bea brought the big one.'],
    zeroDanger: ['No no — Bea can’t win this one!'],
    zeroBusted: ['Bea won one. Zero is gone. Dang.'],
    zeroSaved: ['Phew! Bea’s zero lives. Thank you!'],
    oppDealMade: ['We made ours. Bea is pleased.'],
    oppDealMissed: ['We missed ours. Next deal, neighbor.'],
  },
  nbr4: {
    cutAce: ['Ace cut! Ray saw it coming.'],
    aceSpades: ['Ace of spades! Ray kept the big one.'],
    zeroDanger: ['No no no — Ray can’t win this!'],
    zeroBusted: ['Ray won one. Zero is gone. Ouch.'],
    zeroSaved: ['Saved! Ray’s zero lives. Thanks!'],
    oppDealMade: ['We made ours. Ray is pleased.'],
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
    save: ['Saved you, dear. Like always.', 'Grandma’s got you. Every time.'],
    zeroSavedYou: ['Your zero is safe, sweetheart.', 'Not on Grandma’s watch, dear.'],
    dealMade: ['We did it again, dear.', 'Another one for our scrapbook.'],
  },
  dre: {
    save: ['Got you! That’s what I do.', 'You knew I had that. I knew too.'],
    zeroSavedYou: ['Zero saved! We planned that.', 'I saw it coming. Covered you.'],
    dealMade: ['We’re getting good at this!', 'That’s the team right there!'],
  },
  marcus: {
    save: ['Covered. We’ve done this before.', 'Right on cue, partner.'],
    zeroSavedYou: ['Zero safe. I read that one early.', 'Handled. That’s teamwork.'],
    dealMade: ['Made it. Smooth as ever.', 'We keep doing this. Love it.'],
  },
  theo: {
    save: ['Saved! Did you see that coming?', 'I had a feeling. Nailed it!'],
    zeroSavedYou: ['Your zero lives! Teamwork!', 'Covered you — no thanks needed!'],
    dealMade: ['We made it! Again!', 'Best team at this table!'],
  },
  june: {
    save: ['Saved you! You’re welcome.', 'See? I watch out for you.'],
    zeroSavedYou: ['Zero saved. I owe you one anyway.', 'Got it off you. We’re even.'],
    dealMade: ['Made it! We’re on a roll.', 'Told you we’d get there.'],
  },
  mom: {
    save: ['There. Mom’s got it handled.', 'Saved you, honey. As always.'],
    zeroSavedYou: ['Your zero is safe, sweetie.', 'Mom saw that coming a mile off.'],
    dealMade: ['We made it, honey. Proud of us.', 'Another deal in the books.'],
  },
  dad: {
    save: ['Got it. That’s the job.', 'Saved. You can count on Dad.'],
    zeroSavedYou: ['Zero’s safe. Dad handled it.', 'Took that off you. No problem.'],
    dealMade: ['Made it. Steady as she goes.', 'That’s how we do it.'],
  },
  mae: {
    save: ['Saved you, darling!', 'Mae to the rescue, again!'],
    zeroSavedYou: ['Your zero lives, darling!', 'Covered! Aren’t we a pair?'],
    dealMade: ['We made it, darling!', 'Another win for the dream team!'],
  },
  bill: {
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
