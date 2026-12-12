"use strict";

/**
 * English parts for Y posts. A post is assembled from: [opener] core [detail] [closer] [slang] [emoji].
 *
 * Slots: {target} the user's @handle, {name} the user's name, {team} the user's team, {opp} the team the user played,
 * {myteam} the author's team, {event}, {score}, {stat}, {streak}, {rivalHistory}, {award}, {record}, {club} (new club),
 * {oldclub}, {author} (@handle of the post's author, for media posts).
 * A line is only used when every slot in it has a value. Lines starting with "!" are only used on "spicy".
 * No pronouns for the user (the game lets the player pick them): write around them.
 * Rules: trash talk about the game is fine; never insults about real-world traits, never slurs.
 */
module.exports = {
  open: {
    warm: ["honestly,", "real talk,", "big respect,", "no words.", "wow.", "ok,", "seriously,", "man,", "have to say it,", "what a day.", "can't lie,"],
    neutral: ["ok.", "well,", "so", "anyway,", "alright,", "yeah,", "fine,", "hm,", "update:", "for the record,"],
    tease: ["lol", "funny thing,", "not gonna lie,", "fun fact:", "quick reminder:", "small detail:", "psa:", "breaking:", "be honest,"],
    salty: ["sure.", "ok then.", "wow.", "right,", "great,", "honestly,", "of course,", "cool.", "here we go,"],
    hostile: ["let's be real,", "newsflash:", "reminder:", "facts:", "say it with me:", "listen,", "for the people in the back:", "real ones know,"],
  },
  close: {
    warm: ["respect.", "well played.", "deserved.", "keep going.", "proud of this scene.", "see you soon.", "love this game.", "big things ahead.", "nothing but love."],
    neutral: ["moving on.", "next.", "that's it.", "simple.", "we go again.", "back to work.", "onto the next one.", "lots to learn."],
    tease: ["just saying.", "no offense.", "anyway.", "carry on.", "for the record.", "you know it.", "see you soon.", "stay humble."],
    salty: ["whatever.", "moving on i guess.", "cool cool.", "noted.", "fine.", "we'll see.", "next time.", "not mad, just saying."],
    hostile: ["scoreboard.", "stay mad.", "not close.", "facts.", "save this post.", "talk is cheap.", "see you in the bracket.", "mark my words."],
  },
  emoji: {
    warm: ["🙏", "👏", "💪", "🫡", "❤️", "🔥", "🤝"],
    neutral: ["🤝", "👍", "🎮", "📈", "⚽"],
    tease: ["😏", "🤭", "👀", "😂", "💀"],
    salty: ["🙄", "😐", "🤷", "😒"],
    hostile: ["🥱", "🤡", "😴", "🧂"],
  },
  /** short add-ons by author personality */
  slang: {
    funny: ["lmao", "lol", "ngl", "i'm crying"],
    cocky: ["ez", "ngl", "light work"],
    hype: ["LETS GO", "W", "HUGE"],
    salty: ["smh", "unreal"],
    humble: [],
    pro: [],
  },

  sits: {
    // the author's team lost a series to the user's team
    lost_to_you: {
      detail: ["{score} hurts.", "back to the lab.", "lots to fix before {event}."],
      warm: {
        core: [
          "GGs {target}, you were the better side today",
          "gg {target}. no complaints, you earned that one",
          "respect to {target} and {team}, they played it perfectly",
          "tough one for us but {target} was on another level",
          "gg {team}. {target} you were everywhere tonight",
          "credit where it's due: {target} cooked us",
          "gg wp {target}, hope we meet again later in the bracket",
          "hats off to {target}, that was a clinic",
          "gg {target}. playing you makes everyone better", "[close]gg {target}. one goal from a different story", "[rout]gg {target}. we got schooled today",
        ],
        detail: ["{score} is fair, honestly.", "{stat} from {target}, nothing to add.", "good luck in {event}.", "we go again.", "proud of my boys anyway."],
      },
      neutral: {
        core: [
          "gg {team}, we didn't show up today. {target} did",
          "that one's on us. gg {target}",
          "not our day. gg to {team} and {target}",
          "lost to {team}. vods, sleep, go again. gg {target}",
          "gg {target}. next one",
          "{team} were sharper today. gg {target}", "[rout]no excuses. {target} and {team} were miles better", "[rout]that was a beating. gg {target}", "[close]so close. gg {target}, one bounce from a different result",
          "[-rout]gg {target}, we had our chances",
        ],
        detail: ["{score}. we'll be back.", "lots to fix before the next series.", "on to the next one in {event}."],
      },
      salty: {
        core: [
          "gg i guess. {target} hit some shots that won't go in again",
          "{team} got every bounce today. gg {target}",
          "gg {target}. enjoy it, the ball won't be this kind next time",
          "lost to {target}'s highlight reel. cool",
          "funny how {target} only shows up against us",
          "gg. i'd love to see {target} do that on a normal server",
          "congrats {target} on the lucky ceiling shot",
          "gg {target}. the 50s went your way all series", "[close]gg. {target} got the last bounce and that's the story",
        ],
        detail: ["[-rout]{score} doesn't tell the whole story.", "we'll see in the rematch.", "not losing sleep over this.", "one series, relax."],
      },
      hostile: {
        core: [
          "{target} won one series and the timeline acts like it's a world title",
          "gg {target}. still not scared of you",
          "beat us once, {target}. don't get used to it",
          "{target} celebrating like that was hard. it wasn't. we were bad",
          "lost to {target} again and i'm more annoyed than sad",
          "{target} you were lucky and you know it",
          "!{target} needed the whole bracket's luck to beat us",
        ],
        detail: ["{rivalHistory}, this isn't over.", "see you next time, {target}.", "save the celebrations for something that matters."],
      },
    },

    // the author's team beat the user's team
    beat_you: {
      detail: ["{score}.", "on to {event}."],
      warm: {
        core: [
          "[-rout]gg {target}, that was a proper series",
          "[-rout]gg {team}. {target} made us sweat for every goal",
          "[-rout]hard-fought one. respect {target}",
          "gg {target}, you'll get us next time",
          "that was fun. gg {team}, gl {target}",
          "big respect to {target}, nobody made it harder for us this split",
          "gg {target}. that's the level i want every series", "[close]gg {target}, that could have gone either way", "[rout]gg {target}. not your day, you'll be back",
        ],
        detail: ["[-rout]{score}, but closer than it looks.", "{stat} from {target}, scary stuff.", "good luck the rest of the way."],
      },
      neutral: {
        core: [
          "[-rout]gg {team}. job done. {target} made it tough",
          "W vs {team}. on to the next. gg {target}",
          "gg {target}. we take it",
          "solid win against {team}. gg {target}",
          "{team} down. gg {target}, see you again", "[rout]{team} never got going. gg {target}", "[close]survived that one. gg {target}",
        ],
        detail: ["{score}, happy with that.", "back to work tomorrow.", "good test before {event}."],
      },
      tease: {
        core: [
          "gg {target}, i'll send you the replay so you can see where the ball went",
          "sorry {target}, had to do it",
          "{target} came with a plan. we had a better one",
          "gg {team}. {target} you can unmute your mic now",
          "{target} brought the confidence, we brought the goals",
          "someone check on {target} after that one",
          "{target}, the ball is round. we checked",
          "gg {target}. the kickoff is the part where you go for the ball", "[rout]gg {target}. that was a clinic, take notes",
        ],
        detail: ["{score}. no big deal.", "same time next week?", "the replay is free."],
      },
      hostile: {
        core: [
          "{target} talked all week. scoreboard",
          "told you {target}. not even close",
          "{target} is good on Y, less good on the pitch",
          "who was hyping {target} again? asking for {myteam}",
          "{target} needs a new excuse for this one",
          "that's what happens when you talk, {target}",
          "!{target} got exposed and the whole timeline saw it", "[rout]{score}. {target} talked, we scored",
        ],
        detail: ["{score}. read it twice.", "{rivalHistory}, and counting.", "see you next split."],
      },
    },

    // the user's team won an event
    title: {
      detail: ["{streak} too.", "see you at the next one."],
      warm: {
        core: [
          "congrats {target} and {team}, {event} champions. deserved",
          "huge congrats to {target}. that run in {event} was special",
          "{event} champs. well played {target}, you earned every bit of it",
          "{target} lifting a trophy. love to see it",
          "massive {event} from {team}. {target} you were unreal",
          "congrats {target}. hate playing against you, love watching you",
          "{target} won {event} and fully deserved it. what a run",
        ],
        detail: ["enjoy every second.", "{stat} in the final, crazy.", "the scene needed this."],
      },
      neutral: {
        core: [
          "congrats to {team} on {event}. gg {target}",
          "{event} goes to {team}. congrats {target}",
          "well, {team} won {event}. congrats {target}",
          "{team} take {event}. congrats {target}",
        ],
        detail: ["see you at the next event.", "back to work for the rest of us."],
      },
      salty: {
        core: [
          "congrats {target} on {event}. weak bracket but a trophy is a trophy",
          "{target} wins {event} and my timeline is unbearable now",
          "congrats {team}. the draw was kind but still. gg {target}",
          "{event} champion {target}. we'll see how that goes at the next major",
          "{target} won {event}. ok. next",
        ],
        detail: ["one title, relax.", "the next one won't be that easy."],
      },
      hostile: {
        core: [
          "{target} won {event} and now the timeline wants a statue. relax",
          "enjoy it {target}, it won't happen twice",
          "the {event} trophy is in {target}'s hands. i'm going outside",
          "{target} won {event}. i'm still taking {myteam} in a bo7",
          "!{target} with a trophy is a dangerous thing for my timeline",
        ],
        detail: ["{rivalHistory}, remember that.", "see you next split."],
      },
    },

    // the user had a big personal series
    big_game: {
      detail: ["{team} getting serious.", "watch out."],
      warm: {
        core: [
          "{target} with {stat}. are we watching the same game?",
          "{stat} from {target} tonight. ridiculous",
          "somebody put {target} on a poster. {stat}",
          "{target} was on a different planet today. {stat}",
          "{target} just did {stat} against {opp}. i need a minute",
          "{stat}. {target} is not normal",
          "{target} vs {opp}: {stat}. clip it all",
        ],
        detail: ["{streak}.", "best in the region right now?", "the clips are crazy."],
      },
      neutral: {
        core: ["{target}: {stat} vs {opp}", "solid numbers from {target} today. {stat}", "{target} with {stat}. noted", "{stat} for {target} against {opp}"],
        detail: ["consistent.", "one to watch."],
      },
      salty: {
        core: [
          "{target} padding stats against {opp}. wake me up when it's a real team",
          "{stat} vs {opp}? do it against a top team, {target}",
          "{target} gets {stat} and the timeline loses its mind",
          "nice numbers {target}. now do it in a final",
        ],
        detail: ["relax everyone.", "one good series."],
      },
    },

    // the user's team won as the underdog (posted by fan and media accounts)
    upset: {
      detail: ["{score}.", "what a day for {team}."],
      warm: {
        core: [
          "nobody had {team} beating {opp}. {target} didn't read the script",
          "UPSET. {team} over {opp} and {target} was the reason",
          "{team} take down {opp}! {target} what a series",
          "if you bet against {team} today, that's on you. {target} 👏",
          "{opp} lose to {team}. {target} you legend",
        ],
        detail: ["{stat} from {target}.", "the bracket is open now."],
      },
      neutral: {
        core: ["upset alert: {team} beat {opp}. {target} led the way", "{team} beat {opp}. didn't see that coming. {target} 👀", "{team} over {opp}, {target} in form"],
        detail: ["{score}.", "interesting split ahead."],
      },
      tease: {
        core: ["{opp} lost to {team}?? {target} must have been possessed", "{target} beat {opp} and now we have to hear about it all week", "{opp} fans, how are we feeling? {target} says hi"],
        detail: ["{score}. ouch.", "no comment."],
      },
    },

    record: {
      detail: ["history.", "frame it."],
      warm: {
        core: ["new record for {target}: {record}", "{target} just broke the record. {record}", "history made: {target} with {record}", "frame it. {record} by {target}", "{record}. {target} is rewriting the book"],
        detail: ["{team} must be proud.", "unreal season."],
      },
      neutral: {
        core: ["record watch: {target} with {record}", "{target} now holds a record: {record}", "new entry in the record book: {target}, {record}"],
        detail: ["noted.", "the book changes."],
      },
    },

    award: {
      detail: ["what a season.", "deserved."],
      warm: {
        core: ["{award}: {target}. no debate", "congrats {target} on {award}, fully deserved", "{target} takes {award}. what a season", "{award} to {target}. nobody else was close"],
        detail: ["{team} must be proud.", "the work paid off."],
      },
      neutral: {
        core: ["{award} goes to {target}", "{target} named {award}", "{award}: {target} from {team}"],
        detail: ["congrats.", "noted."],
      },
      salty: {
        core: ["{target} for {award}? the voters were busy", "{award} to {target}. i had someone else but ok", "{target} gets {award}. sure"],
        detail: ["whatever.", "my vote was elsewhere."],
      },
    },

    transfer: {
      detail: ["new chapter.", "big move."],
      warm: {
        core: ["welcome to {club}, {target}! big things coming", "{target} to {club}. let's gooo", "{target} joins {club}. this roster is scary now", "{club} got {target}. best signing of the window"],
        detail: ["can't wait for the first series.", "the jersey looks right."],
      },
      neutral: {
        core: ["{target} moves to {club}. interesting one", "{target} leaves {oldclub} for {club}", "{target} is a {club} player now"],
        detail: ["we'll see how it fits.", "busy window."],
      },
      salty: {
        core: ["{target} leaving {oldclub} like that. ok then", "{oldclub} fans won't forget this one, {target}", "{target} chasing a bigger badge at {club}. we'll see", "{target} to {club}. loyalty is dead"],
        detail: ["good luck i guess.", "we'll remember."],
      },
    },

    // a pro challenges the user to a 1v1
    challenge: {
      detail: ["bring your best car.", "my dms are open.", "first to 5.", "stream it."],
      warm: {
        core: ["{target} 1v1 sometime? just for fun", "been watching {target}'s clips. 1v1 me, no pressure", "{target} friendly 1v1 this week? i'll bring snacks"],
        detail: ["no pressure.", "all love."],
      },
      neutral: {
        core: ["{target} 1v1. first to 5. you in?", "curious how {target} does in a 1v1. offer's open", "{target}, showmatch 1v1? the people want it"],
        detail: ["whenever.", "name the day."],
      },
      tease: {
        core: [
          "{target} i'd beat you in a 1v1 and we both know it",
          "{target} looks great with two teammates. 1v1 me",
          "anyone think {target} wins a 1v1 against me? didn't think so",
          "{target} first to 5, loser posts 'you're better than me'. deal?",
          "{target} i've seen your 1s rank. come on then",
        ],
        detail: ["{rivalHistory}, let's settle it.", "loser buys dinner."],
      },
      salty: {
        core: ["{target} gets all the hype. put me in a 1v1 and watch", "tired of hearing about {target}. 1v1, any day this week", "{target} only wins with help. 1v1 proves it"],
        detail: ["{rivalHistory}.", "no teammates to hide behind."],
      },
      hostile: {
        core: [
          "{target} wouldn't last five minutes in a 1v1 against me",
          "{target}, 1v1. or are you only brave on Y?",
          "{target} keeps ducking me. 1v1, first to 7, stream it",
          "!{target} in a 1v1 against me would be a charity stream",
        ],
        detail: ["{rivalHistory}, settle it.", "i'll wait."],
      },
    },

    // a pro calls the user out on a random day
    callout: {
      detail: ["just saying.", "change my mind."],
      tease: {
        core: [
          "{target} is good, but not as good as the edits",
          "{target} fan club is loud today",
          "is {target} overrated or am i crazy",
          "{target} rotating like the ball owes money",
          "{target} has one good clip and a lot of confidence",
        ],
        detail: ["prove me wrong.", "the stats don't lie."],
      },
      salty: {
        core: [
          "still waiting for {target} to win something that matters",
          "{target} gets carried by {team} and everyone calls it skill",
          "{target} and {team} are a lot of noise for that results page",
          "{target} would be decent with a pass now and then",
        ],
        detail: ["look at the standings.", "noise."],
      },
      hostile: {
        core: [
          "{target} is the most overrated player in the league and it's not close",
          "{target}: more posts than passes",
          "someone tell {target} that highlight reels don't win series",
          "!{target} is a ranked hero. pro is a different game",
        ],
        detail: ["facts.", "not sorry."],
      },
    },

    // a pro shows respect on a random day
    shoutout: {
      detail: ["underrated.", "watch this space."],
      warm: {
        core: [
          "nobody reads the play like {target}",
          "{target} is the reason i grind freeplay at night",
          "keep an eye on {target} this split",
          "{target} is underrated. there, i said it",
          "playing against {target} is the best and worst thing ever",
          "{target} has the cleanest touches in the league right now",
        ],
        detail: ["big future.", "respect."],
      },
      neutral: {
        core: ["{target} has been quietly consistent all split", "good to see {target} playing well again", "{target} is one of the steadiest players out there"],
        detail: ["solid.", "noted."],
      },
    },

    fan_praise: {
      detail: ["{team} are lucky.", "the best."],
      warm: {
        core: [
          "{target} is the best player on {team} and it's not close",
          "{target} carrying my mood every week",
          "if {target} is playing, i'm watching",
          "{target} appreciation post. that's it",
          "{target} you're the reason i bought the jersey",
          "nobody plays with more heart than {target}",
          "{target} {streak}. unreal",
          "my whole friend group is {target} fans now",
        ],
        detail: ["keep going.", "never doubted."],
      },
    },

    fan_hate: {
      detail: ["{team} deserve better.", "rough."],
      salty: {
        core: [
          "{target} has been invisible for weeks",
          "what happened to {target}? asking as a fan",
          "bench {target}. i said what i said",
          "{target} needs a break, {team} need results",
          "{target} you're better than this. show it",
          "{target} {streak}. something has to change",
        ],
        detail: ["sad to watch.", "wake up."],
      },
      hostile: {
        core: [
          "{target} is the problem on {team}",
          "{target} might be the worst rotation i've seen in pro",
          "watching {target} this week was painful",
          "{team} lose again and {target} is posting gifs",
          "!{target} should pay us back for watching",
        ],
        detail: ["done.", "unfollow."],
      },
    },

    // a teammate with good chemistry
    mate_hype: {
      detail: ["love this team.", "next one."],
      warm: {
        core: [
          "my teammate {target} is different",
          "playing next to {target} is cheat codes",
          "{target} again. i just pass and watch",
          "nobody i'd rather have on my wing than {target}",
          "{target} carried, i just vibed",
          "{target} reads my passes before i make them",
          "proud to share a team with {target}",
        ],
        detail: ["{stat}, too.", "{streak}."],
      },
    },

    // a teammate with bad chemistry
    mate_cold: {
      detail: ["we need everyone.", "next time."],
      neutral: {
        core: ["some of us showed up today. right {target}?", "we need everyone pulling the same way. everyone. {target}", "nice that {target} had fun out there", "team game, {target}. team game"],
        detail: ["vod review tomorrow.", "talk later."],
      },
      salty: {
        core: ["maybe {target} can pass next time", "{target} playing solo queue in an official", "great series from two of us, {target}", "{target} chasing stats while we chase the ball"],
        detail: ["just saying.", "fix it."],
      },
    },

    // a rival on a random day
    rival_jab: {
      detail: ["{rivalHistory}.", "not forgotten."],
      tease: {
        core: [
          "{target} has been quiet since our last series. interesting",
          "i hope {target} is ready. we've been ready",
          "every time {target} gets hyped up i remember our last series",
          "{target} vs me again soon. you all know how this ends",
        ],
        detail: ["{rivalHistory}.", "can't wait."],
      },
      salty: {
        core: ["still thinking about {target}'s celebration. weird", "{target} posting gym pics while i'm watching vods of those mistakes", "{target} got lucky last time. that's all i'll say"],
        detail: ["{rivalHistory}.", "we'll see."],
      },
      hostile: {
        core: ["{target} is my favourite opponent. easy to read", "{target} keeps talking, i keep winning. simple", "!{target} needs a rival who isn't me, this is getting sad"],
        detail: ["{rivalHistory}.", "see you soon."],
      },
    },

    // a media account about a feud between the user and the author
    feud_news: {
      detail: ["🍿", "the bracket can't come soon enough."],
      neutral: {
        core: [
          "the beef between {target} and {author} is getting serious",
          "{author} vs {target} is the rivalry of the split and nobody can convince me otherwise",
          "{author} and {target} going back and forth again. we love to see it",
          "{target} and {author} on the timeline again. next series is a must-watch",
        ],
        detail: ["{rivalHistory}.", "grab your popcorn."],
      },
    },
  },

  // the user's replies: family (what the post was) -> tone -> lines. The game puts the @handle in front.
  reply: {
    praise: {
      nett: ["thank you, that means a lot", "appreciate it! means more coming from you", "thanks, see you in the bracket", "love this. thank you", "means a lot, thanks for the kind words", "thank you! we keep building"],
      cool: ["appreciate it", "ha, thanks. just doing my thing", "thanks. more to come", "cheers. back to the grind", "noted, and appreciated"],
      elegant: ["thank you. the respect goes both ways", "kind words from a great player. thank you", "means a lot. you make this scene better", "thank you. we all push each other", "grateful. see you on the big stage"],
      mutig: ["thanks. and this is only the start", "appreciate it. wait until you see what's next", "thanks, but i'm not done yet", "glad someone noticed. more coming", "thank you. next stop: the trophy"],
      kritisch: ["thanks, but we still have a lot to fix", "appreciate it, but that wasn't my best", "nice words. results matter more though", "thanks. i'm not happy with my game yet"],
      feindlich: ["save the compliments, i'm coming for your spot too", "thanks. still beating you next time", "nice try being friendly, still not friends", "cute. see you in the bracket"],
    },
    gg_won: {
      nett: ["gg! you made it really hard", "gg, great series. good luck the rest of the way", "gg wp, that was fun to play", "gg, you will bounce back for sure", "thanks, gg. was a pleasure"],
      cool: ["gg", "gg. good series", "gg, see you next time", "gg wp", "gg, we'll take it"],
      elegant: ["gg. you pushed us all the way, respect", "gg. a win against you always means something", "gg, honoured to share the pitch", "gg. you made us better today"],
      mutig: ["gg. get used to it", "gg. we're just getting started", "gg. same result next time", "gg. that's how it's going to be this split"],
      kritisch: ["gg, but you made it easy with those rotations", "gg. you need to fix that defense", "gg. honestly expected more from you", "gg. that wasn't your best, was it"],
      feindlich: ["gg. scoreboard says it all", "gg. maybe less talking next time", "gg. stay humble", "cry about it. gg"],
    },
    gg_lost: {
      nett: ["gg, well deserved", "gg, you were the better team today", "gg wp, good luck in the next round", "gg. learned a lot from that one", "congrats, you earned it"],
      cool: ["gg. next time", "gg", "gg. we go again", "gg, fair enough", "gg. noted"],
      elegant: ["gg. you were better, simple as that. congrats", "gg. credit to you, we'll learn from it", "gg. that's how you close a series. respect", "gg. deserved, and good luck"],
      mutig: ["gg. enjoy it, the rematch is mine", "gg. won't happen again", "gg. see you in the playoffs, we'll be ready", "gg. run it back anytime"],
      kritisch: ["gg. a few lucky bounces but ok", "gg. not your cleanest win either", "gg. we gave that series away", "gg. we beat ourselves more than you beat us"],
      feindlich: ["gg. enjoy your one win", "lucky. gg i guess", "gg. you won't be so lucky twice", "gg. don't get used to it"],
    },
    attack: {
      nett: ["all love, see you on the pitch", "fair, i'll keep working", "everyone has opinions. have a good one", "noted. good luck this split", "i'll let my game do the talking. take care"],
      cool: ["ok", "noted.", "lol ok", "if you say so", "cool story. back to practice", "interesting take"],
      elegant: ["i'll answer on the pitch", "results will answer this one", "respectfully, see you in the bracket", "everyone's entitled to an opinion. mine is in the stats", "i'd rather win than argue. see you soon"],
      mutig: ["say it again after our next series", "bold words. we'll see who's laughing", "come find out", "bookmark this. we'll talk again", "i'll be waiting in the bracket"],
      kritisch: ["maybe look at your own results first", "check the standings before posting", "that's rich coming from you", "funny take from someone below us in the table", "your stats say otherwise"],
      feindlich: ["who asked?", "bold words from the bench", "keep my name out of your mouth", "try winning something first", "you're loud for someone with no trophies", "nobody remembers your last series. including you"],
    },
    challenge: {
      nett: ["sounds fun! name the time", "sure, would be a good one. dm me", "i'm in. friendly first to 5?", "always happy to play. let's set it up"],
      cool: ["sure. pick a day", "ok. first to 5", "anytime", "fine by me. dms open"],
      elegant: ["accepted. may the better player win", "happy to. let's put on a show", "challenge accepted, with respect", "let's do it properly. stream it"],
      mutig: ["let's go. loser posts an apology", "anytime, anywhere. bring your best", "you asked for it. first to 7", "set it up. i'll be there"],
      kritisch: ["win something first, then ask", "not worth my time right now", "focus on your team, not on me", "earn it in the bracket first"],
      feindlich: ["you couldn't take a game off me in a 1v1. set it up", "fine. bring tissues", "i'll make it quick. name the day", "1v1? i'd beat you with my eyes closed"],
    },
  },
  replyClose: {
    nett: ["see you soon.", "take care.", "all the best."],
    cool: ["back to work.", "cheers."],
    elegant: ["see you on the pitch.", "respect."],
    mutig: ["mark my words.", "watch this space."],
    kritisch: ["just being honest.", "think about it."],
    feindlich: ["bye.", "next."],
  },
  replyEmoji: {
    nett: ["🙏", "❤️", "🤝"],
    cool: ["🤝", "😎", "🤷"],
    elegant: ["🫡", "🤝"],
    mutig: ["😤", "🔥", "😏"],
    kritisch: ["🤔", "📉"],
    feindlich: ["🥱", "😴", "🤡"],
  },

  // the author answers the user's reply
  answer: {
    warm: ["appreciate that, all love", "respect. see you out there", "love that answer. good luck", "that's class. respect", "fair enough, gl the rest of the way", "all good, see you in the bracket"],
    laugh: ["lmao fair", "ok that one was funny", "i walked into that one", "haha ok you win this round", "can't even be mad at that", "ok you got me there"],
    defend: ["i stand by what i said", "not wrong though", "just an opinion, relax", "the results back me up", "we'll see at the end of the split", "facts are facts"],
    escalate: ["big talk from you", "screenshot this, we'll see who's right", "keep typing, i'll keep winning", "this is why nobody likes playing against you", "say that in the bracket", "you're awfully sensitive for a pro", "!the timeline knows who's right here"],
    retreat: ["not doing this on here", "ok, let's leave it on the pitch", "fair, maybe i went too far", "moving on. gl", "let's keep it on the pitch"],
    accept: ["bet. dms open", "deal. this week, first to 5", "finally. i'll set it up", "you heard it. 1v1 incoming", "perfect. don't back out", "it's on. pick the arena"],
    dodge: ["thought so", "scared, got it", "excuses already", "the offer stays open when you find your courage", "ducking. noted"],
  },

  // fans under the thread
  fan: {
    cheer: ["{target} with the perfect answer", "W reply {target}", "this is why we love {target}", "{target} doesn't miss, on the pitch or on here", "class from {target}", "{target} cooked with that reply"],
    boo: ["{target} that was unnecessary", "{target} take the L on this one", "not a great look {target}", "{target} chill, it's just a post", "{target} let the game do the talking next time"],
    popcorn: ["this thread 🍿", "grabbing popcorn", "the timeline is cooking today", "somebody screenshot this", "can't wait for these two to meet again", "storylines writing themselves"],
  },

  ignore: "(don't answer)",

  // small words for slot values
  words: {
    goals: ["goal", "goals"],
    assists: ["assist", "assists"],
    saves: ["save", "saves"],
    mvp: "MVP",
    streakWin: "{n} wins in a row",
    streakLoss: "{n} losses in a row",
    h2h: "{n} meetings this season",
    h2hScore: "{a}-{b} in our series this season",
    feud: "after everything that was said",
    awards: {
      rookie: "Rookie of the Year", wheel: "Player of the Year", superwheel: "Player of the Year", savior: "Defender of the Year",
      playmaker: "Playmaker of the Year", striker: "Striker of the Year", squad: "Team of the Year", ascent: "Breakout of the Year",
      regional: "a regional award", mvp: "event MVP",
    },
    award: "an award",
    record: "a new record",
    records: { goals: "goals", assists: "assists", saves: "saves", points: "points", mvps: "MVPs", games: "games", wins: "series wins", streak: "series in a row", titles: "titles" },
  },
};
