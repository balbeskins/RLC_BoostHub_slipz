"use strict";

/**
 * English parts, the scene: posts that are not about the user, so the feed is the scene and not only the user.
 * Same rules as en.js. Slots: {myteam} the author's team, {opp} the team they played (or play next), {score} that
 * series (winner first), {other} the @handle of another pro, {otherteam} that pro's team, {club} / {oldclub} a
 * player's new / old club, {event} an event, {rank} a ladder place ("top 10"), {mode} 1v1/2v2/3v3, {city}.
 * Marks: "[close]" / "[rout]" the margin of the series, "[upset]" the weaker side won.
 * Voices: pros (scene_*), clubs (org_*), media accounts (media_*), fans (fan_*).
 * Same situations, tones, order and marks in de-scene.js ("Translate post" gives the same post).
 */
module.exports = {
  sits: {
    // a pro after a win of the own team (not against the user)
    scene_win: {
      detail: ["back to the grind tomorrow.", "good energy in the team.", "onto the next one."],
      warm: {
        core: ["big win for {myteam} today", "gg {opp}, tough series. happy with how we played", "proud of {myteam} today, everyone showed up", "that one felt good. gg {opp}", "{myteam} on the board. thanks for the support", "[close]heart rate still at 180. gg {opp}, what a series", "[close]we take those. gg {opp}, could have gone either way", "[rout]everything clicked today. gg {opp}"],
        detail: ["love this team.", "the fans were loud today."],
      },
      neutral: {
        core: ["W vs {opp}. lots to clean up still", "win is a win. gg {opp}", "solid from {myteam}, not perfect", "series done, gg {opp}. next", "[close]{score}. ugly, but we'll take it", "[rout]{score}. clean. next"],
        detail: ["vod review tonight.", "small mistakes to fix."],
      },
      tease: {
        core: ["{opp} talked a lot this week. scoreboard", "told you {myteam} was ready", "someone check on {opp}", "quiet week for {opp} after that one", "[rout]{score}. no further questions"],
        detail: ["just saying.", "no hard feelings."],
      },
    },

    // a pro after a loss of the own team
    scene_loss: {
      detail: ["we go again.", "back in the lab.", "long night of vods."],
      neutral: {
        core: ["[-rout]not our day. gg {opp}", "{opp} deserved that one", "tough loss for {myteam}. we learn from it", "gg {opp}, they were better today", "rough series. we'll be back", "[close]so close. one goal from a different result. gg {opp}", "[rout]no excuses. {opp} were miles better today", "[rout]{score}. that one is on us. gg {opp}"],
        detail: ["thanks for sticking with us.", "head up."],
      },
      salty: {
        core: ["that series is going to annoy me for a week", "can't play like that against {opp}", "not good enough from {myteam}. me first", "lost to {opp}. not happy", "[close]{score} and i'm still thinking about that last kickoff", "[rout]got cooked by {opp}. deserved, sadly"],
        detail: ["no excuses.", "fix it or go home."],
      },
    },

    // a pro on a quiet day: training, the grind
    scene_grind: {
      detail: ["coffee number three.", "the grind never stops.", "who's up for late scrims?"],
      warm: {
        core: ["great training day with {myteam}", "long practice day, team looks sharp", "best training block in a while for {myteam}", "everyone hungry at {myteam} right now", "new ideas in practice today. excited", "the team call was loud today. good loud"],
        detail: ["good vibes.", "trust the process."],
      },
      neutral: {
        core: ["practice block done. lots to review", "six hours of training, brain is done", "working on kickoffs all day", "free play, then scrims, then vods. repeat", "rotation work today. boring but needed", "two hours of shooting drills. hands are cooked"],
        detail: ["back tomorrow.", "small steps."],
      },
    },

    // a pro looking forward to the next match
    scene_hype: {
      detail: ["see you there.", "tune in.", "can't wait."],
      warm: {
        core: ["{myteam} vs {opp} next. let's go", "big week coming up for {myteam}", "ready for {opp}. been waiting for this one", "matchday soon. {myteam} is ready", "nervous and excited. {opp} next"],
        detail: ["bring the noise.", "all in."],
      },
      tease: {
        core: ["{opp} next. hope they did their homework", "heard {opp} has been practising. good, they'll need it", "{myteam} vs {opp}. one of us is going home sad", "{opp} next. i've watched every one of their vods"],
        detail: ["respectfully.", "just a little fun."],
      },
    },

    // a pro and another pro (not the user)
    scene_banter: {
      detail: ["love you bro.", "see you in the bracket.", "rematch soon."],
      warm: {
        core: ["{other} is so underrated, watch the vods", "respect to {other}, insane season so far", "{other} carried {otherteam} again. unreal", "shoutout {other}, nicest guy in the scene", "{other}'s car control is not human", "playing against {other} is a privilege. a painful one"],
        detail: ["deserved.", "big things coming."],
      },
      tease: {
        core: ["{other} still owes me a rematch", "{other} you know the 1v1 is coming", "someone tell {other} the ceiling is not a strategy", "{other} hiding in free play again?", "{other} demoed me once in 2024 and still talks about it", "{other} please stop flip resetting in my lobbies"],
        detail: ["lol.", "you know who you are."],
      },
      salty: {
        core: ["{other} talks a lot for someone at {otherteam}", "funny how {other} only shows up on Y", "{other} wins one series and suddenly a genius", "{other} and the ceiling. name a worse duo"],
        detail: ["we'll see.", "anyway."],
      },
    },

    // life away from the game
    scene_life: {
      plain: true,
      detail: ["anyway.", "back to normal tomorrow.", "just needed to say it."],
      warm: {
        core: ["slept nine hours. new person", "home cooked meal for once. feels like a holiday", "day off. touching grass, as promised", "family dinner tonight. needed this", "new chair arrived. my back says thank you", "walked the dog for two hours. clear head"],
        detail: ["good day.", "recharged."],
      },
      neutral: {
        core: ["a lot on my mind lately", "quiet day. thinking about stuff", "lost track of what day it is", "need a new playlist for scrims. send ideas", "the internet guy is coming between 8 and 6. pray for me", "rainy day, perfect for vods"],
        detail: ["all good though.", "back soon."],
      },
      tease: {
        core: ["cooked pasta at 2am. it was elite", "my teammates have banned me from the music again", "told myself one game. it's 4am", "bought a plant. it's already dying", "my mum asked if i'm a footballer now. close enough"],
        detail: ["no regrets.", "send help."],
      },
    },

    // a clip of their own
    scene_clip: {
      plain: true,
      detail: ["clip in the replies.", "watched it 40 times already.", "posting it twice if i have to."],
      warm: {
        core: ["best goal i've scored all season. still shaking", "pulled off the double tap in scrims. finally", "the pass, the touch, the finish. team goal of the year", "hit the flip reset i've been working on for weeks"],
        detail: ["the work pays off.", "had to share it."],
      },
      tease: {
        core: ["the wavedash into the shot was planned. i promise", "that ceiling shot was 100 percent intentional. don't check the replay", "musty flick in scrims and nobody was watching. typical", "i meant to do that. obviously", "the ball took a weird bounce and went in. calling it skill"],
        detail: ["trust me.", "no questions."],
      },
    },

    // streaming
    scene_stream: {
      plain: true,
      detail: ["link in bio.", "come say hi.", "chat was wild."],
      warm: {
        core: ["live in 10. ranked grind and good vibes", "stream tonight: 1v1s against chat", "thank you for 1,000 viewers last night. unreal", "ended stream at 4am again. you guys are the best", "live with {other} later. duos, chaos"],
        detail: ["see you there.", "bring snacks."],
      },
      neutral: {
        core: ["no stream today, need a rest", "stream is moving to tomorrow, scrims ran long", "short stream tonight. vod review after", "streaming the team's scrim vods later. learn with me"],
        detail: ["back soon.", "thanks for understanding."],
      },
    },

    // ranked
    scene_ranked: {
      plain: true,
      detail: ["the ladder never sleeps.", "one more game.", "queue times are a crime."],
      warm: {
        core: ["{rank} in {mode} ranked. let's go", "finally hit {rank} in {mode}. grind paid off", "ten win streak in ranked tonight. feeling good", "ranked is fun again. don't jinx it"],
        detail: ["next stop: the top.", "good day."],
      },
      neutral: {
        core: ["ranked grind before scrims", "three hours of {mode} ranked. back where i started", "warming up in ranked, then practice", "{rank} in {mode}. it's a start"],
        detail: ["see you in queue.", "onto the next."],
      },
      salty: {
        core: ["ranked is genuinely unplayable right now", "lost 50 points in {mode} and i don't want to talk about it", "who keeps queuing into me at 3am", "my teammates in ranked are a different sport"],
        detail: ["done for today.", "never again. until tomorrow."],
      },
    },

    // scrims against another team
    scene_scrim: {
      plain: true,
      detail: ["good practice.", "both teams learned a lot.", "thanks for the games."],
      warm: {
        core: ["scrims vs {otherteam} tonight were insane", "great scrims with {otherteam}. intense stuff", "thanks {otherteam} for the scrims. top level", "scrim block vs {otherteam} done. good test"],
        detail: ["see you in the bracket.", "respect."],
      },
      neutral: {
        core: ["scrims vs {otherteam} today. lots to review", "{otherteam} punished every mistake in scrims. good", "long scrim block with {otherteam}. vods now"],
        detail: ["back at it tomorrow.", "useful."],
      },
      tease: {
        core: ["{otherteam} won't tell you about the scrims, so i will", "scrimmed {otherteam}. that's all i'm allowed to say", "{otherteam} had a rough scrim night. no further comment"],
        detail: ["lips sealed.", "you didn't hear it from me."],
      },
    },

    // travelling, bootcamps
    scene_travel: {
      plain: true,
      detail: ["travel day.", "airport food is a sport.", "see you soon."],
      warm: {
        core: ["bootcamp in {city} this week. let's work", "landed in {city}. team house is sick", "flying out for {event}. let's go", "on the way to {event}. the boys are ready"],
        detail: ["can't wait.", "good vibes only."],
      },
      neutral: {
        core: ["six hour flight. vods on the plane", "hotel wifi is a challenge", "jet lag is real. scrims anyway", "packing for {event}. forgot my mousepad again"],
        detail: ["home soon.", "almost there."],
      },
    },

    // a teammate is out (injury, illness, away)
    scene_getwell: {
      plain: true,
      detail: ["we got you.", "take your time.", "the team waits for you."],
      warm: {
        core: ["get well soon {other}, we got your back", "missing {other} in practice already. rest up", "{other} take all the time you need. we'll hold it down", "sending love to {other}. come back strong"],
        detail: ["family first.", "see you soon."],
      },
    },

    // a teammate's birthday
    scene_birthday: {
      plain: true,
      detail: ["love you bro.", "many more.", "cake later."],
      warm: {
        core: ["happy birthday {other}! best teammate there is", "happy birthday to the one and only {other}", "another year of {other} carrying me. happy birthday"],
        detail: ["have a great one.", "enjoy the day."],
      },
      tease: {
        core: ["happy birthday {other}. you're old now", "{other} is a year older and still can't half flip. happy birthday", "happy birthday {other}. the cake is in the team fridge, don't touch it"],
        detail: ["lol.", "love you anyway."],
      },
    },

    // memes of the scene
    scene_meme: {
      plain: true,
      detail: ["every time.", "no notes.", "it is what it is."],
      tease: {
        core: ["every kickoff in pro right now: fake, fake, fake", "the ball has a mind of its own today", "who designed the ceiling and why", "me after one good touch: i am the best player in the world", "the 50/50 i won't win is my favourite part of the game", "coaches when you go for the ball: why"],
        detail: ["lol.", "rocket league is a beautiful game."],
      },
      neutral: {
        core: ["rate my kickoff from 1 to 10. don't answer", "goals are goals. i will take every one", "free flowing. love it when it looks like that", "putting the ball in the net is my job i guess"],
        detail: ["anyway.", "simple."],
      },
    },

    // a pro joined the author's team
    scene_move_in: {
      plain: true,
      detail: ["new chapter.", "let's work.", "can't wait."],
      warm: {
        core: ["welcome to {myteam}, {other}. let's win things", "{other} joins us. this roster is scary now", "first practice with {other} tomorrow. hyped", "big welcome to {other}. the team just got better"],
        detail: ["welcome home.", "big things."],
      },
      tease: {
        core: ["{other} is a teammate now. no more scoring on me in scrims", "welcome {other}. you're on snack duty", "{other} joined {myteam}. finally someone to blame"],
        detail: ["lol.", "kidding. mostly."],
      },
    },

    // a pro left the author's team
    scene_move_out: {
      plain: true,
      detail: ["good luck.", "thanks for everything.", "see you in the bracket."],
      warm: {
        core: ["gonna miss {other}. good luck at {club}", "thank you {other} for everything at {oldclub}. brothers forever", "{other} to {club}. they got a great one", "end of an era. all the best {other}"],
        detail: ["respect.", "nothing but love."],
      },
      neutral: {
        core: ["{other} leaves for {club}. that's the business", "new chapter for {other}. good luck", "{other} moves on. we go again"],
        detail: ["onto the next.", "it happens."],
      },
      salty: {
        core: ["{other} to {club}. didn't see that coming", "found out about {other} leaving on Y. cool", "{other} left {oldclub} mid season. ok then"],
        detail: ["whatever.", "good luck i guess."],
      },
    },

    // a club: matchday
    org_matchday: {
      plain: true,
      detail: ["Let's go.", "Tune in.", "Make some noise."],
      warm: {
        core: ["Matchday. {myteam} vs {opp}", "{opp} next. We're ready", "It's game time. {myteam} vs {opp}", "Big one today: {myteam} against {opp}"],
        detail: ["All in.", "See you there."],
      },
    },

    // a club: news of its own
    org_news: {
      plain: true,
      detail: ["More soon.", "Stay tuned.", "Thank you for the support."],
      warm: {
        core: ["New jersey drops Friday. Get ready", "Bootcamp week for the squad. Big work ahead", "Behind the scenes video is live", "Thank you for 100k. This is just the beginning", "Fan meetup this weekend. Come say hi", "Our players will be streaming all week. Go show some love"],
        detail: ["Link in bio.", "Let's go."],
      },
      neutral: {
        core: ["Practice schedule for the week is set", "Media day today. Smiles on", "Content day. Expect chaos", "The team is back in the office. Work mode"],
        detail: ["More soon.", "Stay tuned."],
      },
    },

    // a club: a new player
    org_welcome: {
      plain: true,
      detail: ["Welcome home.", "Let's write history.", "The roster is complete."],
      warm: {
        core: ["Please welcome {other} to {myteam}", "{other} is ours. Welcome to the family", "Signed. {other} joins {myteam}", "New colours for {other}. Welcome"],
        detail: ["Big things ahead.", "Let's go."],
      },
    },

    // a club: a player's birthday
    org_birthday: {
      plain: true,
      detail: ["Have a great day.", "Many more.", "Cake in the team house."],
      warm: {
        core: ["Happy birthday, {other}!", "Wishing a very happy birthday to {other}", "Today is {other}'s birthday. Send some love"],
        detail: ["From all of us.", "Enjoy it."],
      },
    },

    // media: a result of other teams
    media_result: {
      plain: true,
      detail: ["What a day.", "The bracket is getting interesting.", "More to come."],
      neutral: {
        core: ["{myteam} beat {opp}, {score}", "Result: {myteam} {score} {opp}", "{myteam} take the series against {opp}. {score}", "[close]{myteam} edge {opp} {score}. That one went the distance", "[rout]{myteam} sweep {opp}. {score}", "[rout]Statement win: {myteam} {score} {opp}", "[upset]Upset. {myteam} beat {opp} {score}"],
        detail: ["Big result.", "Noted."],
      },
      tease: {
        core: ["{opp} won't want to watch that one back. {myteam} win {score}", "{myteam} send {opp} home. {score}", "[upset]Nobody had {myteam} beating {opp}. {score}"],
        detail: ["Ouch.", "Big one."],
      },
    },

    // media: rumours in the transfer window
    media_rumour: {
      plain: true,
      detail: ["More soon.", "Nothing signed yet.", "Developing."],
      neutral: {
        core: ["Hearing {club} are looking at {other}", "Sources: {club} have made contact about {other}", "{other} and {club}? Talks are said to be happening", "Interest in {other} from more than one team, {club} among them"],
        detail: ["Stay tuned.", "Nothing official yet."],
      },
      tease: {
        core: ["{other} to {club}? Where there's smoke...", "{club} fans, keep an eye on {other}", "The {other} to {club} rumours won't go away"],
        detail: ["Just saying.", "We'll see."],
      },
    },

    // media: the ranked ladder
    media_ranked: {
      plain: true,
      detail: ["The ladder is moving.", "Climbing.", "Watch this space."],
      neutral: {
        core: ["{other} is {rank} in {mode} ranked right now", "Ladder check: {other} sits {rank} in {mode}", "{other} climbs to {rank} in {mode} ranked"],
        detail: ["Grinding.", "Noted."],
      },
    },

    // media: what is coming
    media_hype: {
      plain: true,
      detail: ["Don't miss it.", "Set a reminder.", "Big week."],
      neutral: {
        core: ["{myteam} vs {opp} is the one to watch this week", "Coming up: {myteam} against {opp}", "{event} is around the corner. Who are you picking?", "{event} starts soon. Predictions in the replies"],
        detail: ["Tune in.", "Can't wait."],
      },
    },

    // a fan about the scene
    fan_scene: {
      plain: true,
      detail: ["no debate.", "i said what i said.", "fight me."],
      warm: {
        core: ["{other} is my favourite player and nobody can change that", "{myteam} vs {opp} with snacks ready. let's go", "watching {other} vods instead of sleeping again", "{otherteam} fans, where you at", "{other} clip of the week, easily"],
        detail: ["love this game.", "what a scene."],
      },
      tease: {
        core: ["{other} needs to stop flip resetting on my timeline", "{otherteam} fans are too quiet this week", "{opp} fans already in the replies, i can feel it", "{other} posting at 3am again. sleep"],
        detail: ["lol.", "you know it."],
      },
    },
  },
};
