"use strict";

/**
 * English parts, second set: 1v1 duels (with the rivals plugin) and the user's own posts (composer).
 * Same rules as en.js. In compose lines {target} is the player the user writes to.
 */
module.exports = {
  sits: {
    // someone accepts the user's 1v1 challenge
    duel_accept: {
      detail: ["first to 5.", "name the arena.", "stream it.", "no excuses after."],
      warm: {
        core: ["{target} you're on. friendly 1v1, name the day", "love it {target}. 1v1 accepted, gl", "{target} accepted. should be a fun one", "{target} yes! 1v1, let's give them a show"],
        detail: ["all love.", "gl hf."],
      },
      neutral: {
        core: ["{target} 1v1 accepted. first to 5", "ok {target}, it's on", "{target} deal. 1v1 this week", "{target} accepted. let's set it up"],
        detail: ["dms open.", "whenever suits."],
      },
      tease: {
        core: ["{target} finally asked. accepted", "{target} you sure about this? accepted", "{target} 1v1 accepted. clear your schedule for the loss", "{target} accepted. hope your fans can take it"],
        detail: ["bring tissues.", "don't back out now."],
      },
      hostile: {
        core: ["{target} accepted. this will be short", "{target} you really want this? fine. i'll make it quick", "!{target} accepted. hope your fans like losses", "{target} accepted. stay off Y after it"],
        detail: ["{rivalHistory}.", "see you there."],
      },
    },

    // someone turns the user's 1v1 challenge down
    duel_decline: {
      detail: ["maybe after the split.", "focus."],
      neutral: {
        core: ["{target} can't this week, maybe after the event", "{target} schedule's full. another time", "{target} not now. team comes first"],
        detail: ["no hard feelings.", "gl this week."],
      },
      tease: {
        core: ["{target} 1v1? earn it in the bracket first", "{target} not today. win something first", "{target} cute challenge. pass"],
        detail: ["lol.", "maybe next season."],
      },
      salty: {
        core: ["{target} i don't do publicity stunts", "{target} wants clout. pass", "{target} posting challenges instead of practising. no"],
        detail: ["whatever.", "not interested."],
      },
    },

    // the author won a 1v1 against the user
    duel_won: {
      detail: ["rematch anytime.", "good practice."],
      warm: {
        core: ["gg {target}, fun 1v1. {score}", "{score} vs {target}. good games, rematch anytime", "gg {target}, that was close. {score}", "gg {target}, closer than the score says"],
        detail: ["respect.", "well played."],
      },
      tease: {
        core: ["{score}. thanks for the practice {target}", "{target} that 1v1 went exactly how i said. {score}", "{target} the 1v1 is in the books. {score}", "{target} told you. gg though"],
        detail: ["see you next time.", "screenshot it."],
      },
      hostile: {
        core: ["{score}. {target} talked a lot for that", "told you {target}. {score}, not close", "{target} wanted the 1v1. got it", "!{target} that 1v1 was a charity stream after all"],
        detail: ["scoreboard.", "next."],
      },
    },

    // the author lost a 1v1 against the user
    duel_lost: {
      detail: ["rematch soon.", "back to training."],
      warm: {
        core: ["gg {target}, you earned that one", "{target} too good today. respect, {score}", "gg {target}. {score}, fair result", "gg {target}, you were sharper today"],
        detail: ["respect.", "well played."],
      },
      neutral: {
        core: ["{target} takes the 1v1. gg", "{score}. {target} was better today", "{target} wins the 1v1. noted", "gg {target}. back to the drawing board"],
        detail: ["next time.", "fair."],
      },
      salty: {
        core: ["{target} won the 1v1. lucky bounces but fine", "{score}. rematch {target}, i want that back", "{target} got the 1v1. enjoy it while it lasts", "gg {target}. not my day"],
        detail: ["we go again.", "not over."],
      },
    },

    // an old teammate says goodbye when the user changes clubs
    transfer_bye: {
      detail: ["see you in the bracket.", "thanks for everything."],
      warm: {
        core: ["good luck at {club}, {target}. was a pleasure", "gonna miss you in the call, {target}. go win things at {club}", "{target} off to {club}. thanks for everything, brother", "proud of you {target}. {club} got a great one"],
        detail: ["respect.", "stay in touch."],
      },
      neutral: {
        core: ["{target} leaves for {club}. good luck", "end of a chapter. all the best at {club}, {target}", "{target} to {club}. that's the business"],
        detail: ["onto the next.", "it happens."],
      },
      salty: {
        core: ["found out {target} was leaving on Y. nice", "{target} chose {club}. ok then", "{target} gone to {club}. see you in the bracket i guess"],
        detail: ["whatever.", "good luck i guess."],
      },
    },

    // fans after a loss of the user's team: head up
    fan_support: {
      detail: ["we go again.", "{team} till the end."],
      warm: {
        core: ["head up {target}, one bad day doesn't change anything", "still with you {target}. always", "{target} we believe in you. next one", "tough loss but {target} gave everything. proud", "[rout]rough one, {target}. we're still here", "[close]so close {target}. next time it falls your way"],
        detail: ["proud anyway.", "next one is ours."],
      },
    },

    // media: a transfer rumour about the user
    rumour: {
      plain: true,
      detail: ["nothing signed yet.", "developing.", "more soon."],
      neutral: {
        core: ["hearing {club} are interested in {target}", "sources: {club} have asked about {target}", "{target} and {club}? talks said to be early", "{club} keeping an eye on {target}, we're told"],
        detail: ["stay tuned.", "nothing official."],
      },
      tease: {
        core: ["{target} to {club}? the smoke is real", "{club} fans, keep an eye on {target}", "{target} liking {club} posts at 2am. just saying"],
        detail: ["just saying.", "we'll see."],
      },
    },
  },

  /** the user turns a 1v1 down politely (the "Ablehnen" button) */
  replyDecline: ["not this week, sorry. another time", "have to focus on the team right now. maybe later", "pass for now. gl this week", "can't make it work right now. rain check"],

  /** the user's own posts: kind -> tone -> lines (the composer) */
  compose: {
    announce: {
      cool: ["quiet week. loud weekend", "head down, working", "focused. that's all", "back in the lab", "{target} see you this weekend"],
      mutig: ["this split is mine", "watch this weekend", "nobody is stopping us this time", "trophy or nothing", "{target} you're next"],
      elegant: ["grateful for every game. on to the next", "big respect to everyone in this scene. now let's play", "let the games speak", "{target} looking forward to a great series"],
      feindlich: ["the timeline is loud for people with no trophies", "some of you should practise more and post less", "!a few teams are about to get a reality check", "{target} enjoy your last good week"],
    },
    challenge: {
      nett: ["{target} friendly 1v1 sometime? would be fun", "{target} up for a 1v1 this week? all love", "{target} 1v1 for fun, first to 5?"],
      cool: ["{target} 1v1. first to 5. you in?", "{target} 1v1 this week?", "{target} showmatch 1v1? the people want it"],
      elegant: ["{target} a 1v1 between us, for the fans. accept?", "{target} 1v1, with respect. let's put on a show", "{target} best of the scene, let's see it in a 1v1"],
      mutig: ["{target} 1v1. first to 7. loser posts an apology", "{target} come 1v1. no teammates to hide behind", "{target} let's settle it. 1v1, stream it", "{target} 1v1 me. any day this week"],
      feindlich: ["{target} 1v1. or are you only brave on Y?", "{target} keeps ducking me. 1v1, now", "{target} 1v1 and i'll show everyone what you are", "!{target} 1v1. bring tissues"],
    },
    praise: {
      nett: ["{target} what a season. well deserved", "shoutout to {target}, always fun to play against", "{target} keeps getting better. respect", "big respect to {target}"],
      cool: ["{target} is the real deal", "{target} cooking lately", "{target} different level right now", "{target} kept that series honest"],
      elegant: ["{target} one of the best in the scene. honour to share the pitch", "the way {target} reads the game. class", "{target} makes everyone around better. respect"],
    },
    critic: {
      kritisch: ["{target} talks a lot for those results", "{target} needs to fix the rotations before posting", "{target} is overrated and the stats agree", "{target} that defense last week, come on"],
      feindlich: ["{target} is carried and everyone knows it", "{target} please stay off Y and practise", "!{target} watching your vods is a punishment", "{target} the bracket will humble you"],
      cool: ["{target} not convinced yet", "{target} we'll see", "{target} interesting choices lately", "{target} hm."],
    },
    mood: {
      nett: ["great day. thanks to everyone cheering", "love this team", "grateful. back to work tomorrow", "good vibes in the house"],
      cool: ["one game at a time", "back to work", "learning every day", "next."],
      mutig: ["we're not done. not even close", "this team is going places", "pressure is a privilege", "best is yet to come"],
      kritisch: ["not good enough from me. on me", "we have to be better, simple", "rough week. lots to fix", "tired of the excuses, mine included"],
    },
  },
};
