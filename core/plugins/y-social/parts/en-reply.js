"use strict";

/**
 * English answers of the user, by what the post is (logic.replyFamily): the six tones each, written for that
 * situation. Under something nice "kritisch" is self-criticism; under an attack it is criticism of the author.
 * Marks in front of a line (engine.fits): "[close]" / "[rout]" / "[clear]" the margin of the result, "[mate]" a
 * teammate wrote it, "[fan]" fans or media, "[pro]" a pro of another team; "[-rout]" not after a rout.
 * Same order and marks in de-reply.js (the second language of a reply is the same try).
 */
module.exports = {
  reply: {
    // a fair GG from the side the user's team beat
    gg_won: {
      nett: ["gg! you made it really hard", "gg, great series. good luck the rest of the way", "gg wp, that was fun to play", "gg, you will bounce back for sure", "thanks, gg. was a pleasure", "[close]gg! that could have gone either way", "[rout]gg, heads up. days like that happen to everyone"],
      cool: ["gg", "gg. good series", "gg, see you next time", "gg wp", "gg, we'll take it", "[close]gg. close one"],
      elegant: ["gg. you pushed us all the way, respect", "gg. a win against you always means something", "gg, honoured to share the pitch", "gg. you made us better today", "[close]gg. one goal in it, credit to you"],
      mutig: ["gg. get used to it", "gg. we're just getting started", "gg. same result next time", "gg. that's how it's going to be this split", "[rout]gg. statement made"],
      kritisch: ["gg, but you made it easy with those rotations", "gg. you need to fix that defense", "gg. honestly expected more from you", "gg. that wasn't your best, was it", "[rout]gg. that wasn't close at all"],
      feindlich: ["gg. scoreboard says it all", "gg. maybe less talking next time", "gg. stay humble", "cry about it. gg", "[rout]gg. read the score twice"],
    },
    // a fair GG from the side that beat the user's team
    gg_lost: {
      nett: ["gg, well deserved", "gg, you were the better team today", "gg wp, good luck in the next round", "gg. learned a lot from that one", "congrats, you earned it", "[close]gg. could have gone either way, congrats", "[rout]gg, you were miles better today"],
      cool: ["gg. next time", "gg", "gg. we go again", "gg, fair enough", "gg. noted", "[close]gg. so close"],
      elegant: ["gg. you were better, simple as that. congrats", "gg. credit to you, we'll learn from it", "gg. that's how you close a series. respect", "gg. deserved, and good luck", "[close]gg. small margins, and you got them. respect"],
      mutig: ["gg. enjoy it, the rematch is mine", "gg. won't happen again", "gg. see you in the playoffs, we'll be ready", "gg. run it back anytime", "[rout]gg. that was embarrassing from us. never again"],
      kritisch: ["[-rout]gg. a few lucky bounces but ok", "gg. not your cleanest win either", "[-rout]gg. we gave that series away", "gg. we beat ourselves more than you beat us", "[rout]gg. we didn't show up at all today"],
      feindlich: ["gg. enjoy your one win", "[-rout]lucky. gg i guess", "gg. you won't be so lucky twice", "gg. don't get used to it"],
    },
    // fans or media praise the user
    fan_praise: {
      nett: ["thank you! the support means everything", "love you guys, thank you", "this is why we grind. thank you", "appreciate you, seriously", "thanks for watching every week"],
      cool: ["appreciate it", "thanks. more to come", "glad you enjoyed it", "cheers. back to work", "noted, and appreciated"],
      elegant: ["thank you. the team deserves this as much as i do", "kind words. we'll keep giving you reasons", "grateful for the support, always", "thank you. it's a team game, they made it easy"],
      mutig: ["thanks. and this is only the start", "you haven't seen anything yet", "stick around, the best is coming", "thank you. next stop: the trophy"],
      kritisch: ["thank you, but i can play a lot better", "appreciate it. still mistakes to clean up though", "thanks, but one good series means nothing yet", "kind, but i'm not satisfied yet"],
      feindlich: ["where were you when we were losing?", "now you're here? cute", "fair-weather fan spotted", "thanks i guess. remember this next time we lose"],
    },
    // a title, an award, a record
    congrats: {
      nett: ["thank you! still can't believe it", "thanks so much, the whole team earned this", "thank you! what a ride", "appreciate it, this one means a lot"],
      cool: ["thanks. one down", "appreciate it", "cheers. back to work monday", "thanks, it's sinking in slowly"],
      elegant: ["thank you. honoured, and grateful to everyone around me", "thank you. a team effort from start to finish", "grateful. respect to everyone we faced", "thank you. couldn't have done it alone"],
      mutig: ["thanks. now we go for the next one", "thanks. first of many", "thank you. get used to seeing us up here", "thanks. the hunger doesn't stop here"],
      kritisch: ["thank you, but there's still a lot i want to improve", "appreciate it. honestly, i wasn't at my best every game", "thanks. now the real work starts", "thanks, but we can be much better"],
      feindlich: ["thanks. tell the doubters", "remember who said we couldn't do it?", "thanks. the haters are quiet today", "appreciated. some people owe us an apology"],
    },
    // a teammate hypes the user
    mate_praise: {
      nett: ["couldn't do it without you", "love playing with you, bro", "you make it easy. thank you", "best teammate there is"],
      cool: ["we eat together", "same energy next series", "team effort, as always", "next one, same thing"],
      elegant: ["all credit to the team. you set it up every time", "the passes were yours. thank you", "proud to share a team with you", "this team makes me better every day"],
      mutig: ["and we're just getting started", "next series, same thing", "nobody stops this duo", "watch what we do next"],
      kritisch: ["thanks, but we both know we can play better", "appreciate it. let's clean up the defense though", "kind of you. vod review is still tomorrow", "thanks. we gave away too many chances"],
      feindlich: ["save the hype, just pass me the ball", "less posting, more rotating", "cool. now show up in scrims too", "nice words. now do it every series"],
    },
    // fans after a loss: head up
    support: {
      nett: ["thank you, that means a lot right now", "appreciate you sticking with us", "thanks. we'll come back stronger", "your support is everything, thank you"],
      cool: ["thanks. we go again", "appreciate it. back to work", "thanks. next one", "cheers. eyes forward"],
      elegant: ["thank you. days like this show who's really with us", "grateful for you. we owe you a better one", "thank you. we'll learn from this", "thank you. the next one is for you"],
      mutig: ["thanks. this won't happen again", "we'll be back, and louder", "remember this one. the comeback is coming", "thanks. the next series is ours"],
      kritisch: ["thank you, but that was not good enough from me", "appreciate it. no excuses though, we were bad", "thanks. i have to be better, simple as", "kind, but we let you down today"],
      feindlich: ["save the pity", "we don't need sympathy, we need wins", "don't feel sorry for us", "we'll be fine. watch"],
    },
    // fans welcome the user at a new club
    welcome: {
      nett: ["thank you! so happy to be here", "thanks for the warm welcome", "can't wait to play for you", "thank you, it already feels like home"],
      cool: ["happy to be here", "let's get to work", "thanks. see you at the first series", "new colours, same game"],
      elegant: ["thank you. proud to wear these colours", "grateful for the welcome. i'll give everything", "thank you. honoured to join this team", "thank you. let's write something special together"],
      mutig: ["let's win some trophies", "i'm here to win. that's it", "this roster is going all the way", "buckle up"],
      kritisch: ["thanks. lots of work ahead to earn this", "appreciate it. i still have to prove myself here", "thank you. first i need to earn my spot", "kind. the results will decide"],
      feindlich: ["thanks. the old club will regret it", "my old team will be watching this one closely", "some said i'd never get here. look now", "thanks. the doubters can stay quiet now"],
    },
    // an old teammate says goodbye
    farewell: {
      nett: ["thank you for everything, brother", "gonna miss playing with you", "thank you. stay in touch", "nothing but love for you"],
      cool: ["see you on the other side", "gl out there", "it was fun. see you around", "catch you in the bracket"],
      elegant: ["thank you for every series together. good luck", "grateful for what we built. all the best", "you made me better. thank you", "respect forever. see you on the pitch"],
      mutig: ["see you in the bracket. no mercy", "can't wait to play against you", "first meeting, i'm scoring on you", "don't expect a gift when we meet"],
      kritisch: ["thanks. i wish it had ended differently", "appreciate it. we should have won more together", "thanks. some things i'd do differently", "kind. we both know it didn't always work"],
      feindlich: ["sure. now you can stop blaming me", "funny, you never said that while we played together", "save it", "you'll miss my goals more than me"],
    },
    // a friendly answer back in a thread
    friendly: {
      nett: ["always", "all love", "see you soon", "likewise, take care"],
      cool: ["for sure", "anytime", "bet", "same"],
      elegant: ["respect", "likewise", "always a pleasure", "same to you"],
      mutig: ["see you in the bracket then", "save that energy for our next series", "now we both have to deliver", "next time on the pitch"],
      kritisch: ["let's see if it holds up", "words are easy. we'll see", "we'll talk again after the next meeting", "hm. we'll see"],
      feindlich: ["don't get comfortable", "nice try. still not friends", "ok, now go away", "don't push it"],
    },
    // the winner rubs it in (the user's team lost)
    gloat: {
      nett: ["gg, you earned the bragging rights", "gg. enjoy it, deserved", "fair, you were better today", "take the win. gg"],
      cool: ["lol ok", "enjoy it", "gg. see you next time", "noted"],
      elegant: ["you earned the talk today. we'll answer on the pitch", "credit to you. see you in the rematch", "won fair and square. respect, even with the jokes", "fair enough. the rematch will be fun"],
      mutig: ["enjoy it while it lasts", "screenshot it. it won't happen again", "the rematch is mine", "laugh now. see you in the bracket"],
      kritisch: ["loud for one series win", "relax, it's one series", "[-rout]you needed every bounce for that", "talk to me when you win something that counts"],
      feindlich: ["one win and you're a comedian now?", "enjoy your one highlight", "nobody asked", "first good week in months and you're this loud"],
    },
    // the loser blames luck (the user's team won)
    sore_loser: {
      nett: ["gg, you pushed us hard", "gg. bounces go both ways, we got some today", "gg, you'll get us next time", "gg, honestly it was a fun series"],
      cool: ["gg. luck is a skill", "gg", "scoreboard though", "gg. see you next time"],
      elegant: ["gg. happy to play you again, any time", "gg. the replay is there for anyone who wants it", "a win is a win. respect anyway", "gg. you'll be dangerous next time, no doubt"],
      mutig: ["same result next time", "run it back, same score", "lucky twice? let's see", "bring that energy to the rematch"],
      kritisch: ["blaming luck? watch the replay", "every series, the same excuses", "maybe fix your defense instead of blaming the ball", "you lost the 50s because you were late"],
      feindlich: ["cry about it", "cope", "excuses are free, i guess", "stay mad"],
    },
    // someone plays the user's success down
    envy: {
      nett: ["fair, we'll keep working", "everyone's entitled to an opinion. have a good one", "all good, we'll let the results talk", "i hear you. see you on the pitch"],
      cool: ["the trophy is still heavy though", "ok", "noted", "lol ok"],
      elegant: ["we can only beat who's in front of us", "results speak louder than takes", "respectfully, the stats are public", "i'd rather win than debate it"],
      mutig: ["see you at the next one. same result", "come and take it then", "bookmark this", "we'll do it again. watch"],
      kritisch: ["weak bracket? you were in it", "funny take from someone who didn't make it", "check the standings", "you had the same chance"],
      feindlich: ["cope", "jealousy is loud today", "stay mad", "salty much?"],
    },
    // light banter
    tease: {
      nett: ["haha fair, i'll take it", "lol you got me", "ok that one was funny", "love you too"],
      cool: ["lol", "sure", "we'll see", "if you say so"],
      elegant: ["i'll let the next series answer that", "fair point, well made", "touché", "respectfully, see you in the bracket"],
      mutig: ["say that to my face in the bracket", "keep talking, i'll keep scoring", "you're next", "watch this space"],
      kritisch: ["funny, coming from you", "at least my clips are real", "try the scoreboard next time", "check the standings before the jokes"],
      feindlich: ["who asked?", "not funny, try again", "stick to the bench", "go touch grass"],
    },
    // disappointed fans
    fan_critic: {
      nett: ["fair. we'll be better", "i hear you. it hurts us too", "you have every right to be upset. we'll fix it", "thanks for still watching. we'll turn it around"],
      cool: ["noted. next one", "fair. watch the next series", "we go again", "heard"],
      elegant: ["the criticism is fair. we'll answer on the pitch", "i'd rather earn your trust back than argue", "you deserve better and we know it", "fair enough. results will change that"],
      mutig: ["watch the next series", "save this post and come back in a week", "remember this when we turn it around", "the comeback starts now"],
      kritisch: ["you watched one game", "easy to say from the couch", "watch the full series before posting", "one bad day and everyone's an analyst"],
      feindlich: ["unfollow then", "nobody's forcing you to watch", "go cheer for someone else", "the door is right there"],
    },
    // a teammate criticises the user in public
    mate_critic: {
      nett: ["fair, i'll own my part", "you're right, i have to be better", "my bad. we fix it together", "fair. let's talk after scrims"],
      cool: ["let's talk in the vod review", "not on here. call later", "noted. scrims tomorrow", "we'll sort it out"],
      elegant: ["we win together, we lose together", "let's keep this in the team", "i'd rather fix it in the call than on here", "we're a team. let's act like one"],
      mutig: ["watch me next series", "i'll answer on the pitch", "next series, i'll carry", "fine. i'll show you"],
      kritisch: ["look at your own rotations first", "maybe start with your own vods", "your touches weren't great either", "funny, the replay says otherwise"],
      feindlich: ["maybe pass the ball then", "talk less, rotate more", "say that in the call, not on Y", "don't start this in public"],
    },
    // called out for leaving a club
    loyalty: {
      nett: ["nothing but love for my old team", "i'll always be thankful for my time there", "no bad blood, just a new chapter", "they'll always be family"],
      cool: ["business is business", "it's a career. that's all", "new chapter, that's it", "it happens"],
      elegant: ["grateful for every day there. time for something new", "i gave everything there. now i give everything here", "respect to my old team, always", "every career has chapters"],
      mutig: ["watch what we do now", "you'll understand at the end of the split", "judge me on the results", "see you in the bracket"],
      kritisch: ["they made their choice too", "loyalty goes both ways", "you don't know the full story", "ask the club why"],
      feindlich: ["stay mad", "who asked?", "not your career", "cry about it"],
    },
    // mocked for saying no to a 1v1
    dodge_taunt: {
      nett: ["another time, promise", "busy week. we'll do it", "no hard feelings. soon", "it'll happen, just not now"],
      cool: ["busy week. relax", "lol ok", "you'll live", "patience"],
      elegant: ["the time will come. i'll let you know", "when the schedule allows, with pleasure", "my team comes first. it can wait", "respectfully, it'll happen when it makes sense"],
      mutig: ["ask me again after the event", "win a series against us first", "when it happens, you'll wish it hadn't", "you'll get it. and regret it"],
      kritisch: ["i don't do content for clicks", "you need the views more than i do", "this is pure clout chasing", "focus on your own team"],
      feindlich: ["keep crying", "nobody's scared of you", "so desperate for attention", "go farm someone else"],
    },
    // the user's 1v1 was accepted
    duel_on: {
      nett: ["let's go! gl hf", "can't wait. this will be fun", "love it. see you there", "thanks for taking it. gl"],
      cool: ["see you there", "set the date", "bet", "dms"],
      elegant: ["may the better player win", "a pleasure. let's give them a show", "respect for taking it. see you there", "let's make it a good one"],
      mutig: ["clear your schedule for the loss", "warm up well. you'll need it", "first to 5. you won't get 3", "bring your best. still won't be enough"],
      kritisch: ["took you long enough", "finally. thought you'd hide", "about time", "we'll see if you actually show up"],
      feindlich: ["this will be quick", "bring tissues", "hope your fans can handle it", "i'll make it short"],
    },
    // the user's 1v1 was turned down
    duel_declined: {
      nett: ["fair, team first. offer stands", "no worries, whenever you're ready", "all good. good luck this week", "understood. another time", "[mate]fair. we see each other every day anyway"],
      cool: ["whenever you're ready", "noted. offer stands", "ok. rain check", "no stress", "[mate]ok. scrims it is then"],
      elegant: ["respect. the offer stands", "understood. the door stays open", "makes sense. let's do it when the time is right", "fair. focus on the team, i'll be here", "[mate]right call. the team comes first for me too"],
      mutig: ["noted. i'll ask again after the next win", "you can't dodge forever", "i'll keep asking", "fine. i'll earn it in the bracket then", "[mate]fine. after the event, you and me"],
      kritisch: ["convenient timing", "the team has been your excuse all month", "busy, or scared?", "interesting. you had time for ranked", "[mate]you could use the practice, honestly"],
      feindlich: ["scared?", "thought so", "ducking. noted", "the chicken emoji was made for this", "[mate]scared of your own teammate?"],
    },
    // the user won the 1v1
    duel_won: {
      nett: ["gg, that was fun", "gg! you made it close", "gg, rematch anytime", "thanks for the games, gg"],
      cool: ["gg", "gg. rematch whenever", "gg wp", "fun one. gg"],
      elegant: ["gg. you made me work for it", "gg. respect for playing it out", "gg. a pleasure, honestly", "gg. you'll get me next time, no doubt"],
      mutig: ["told you", "gg. same result next time", "the 1v1 is mine. as promised", "next challenger?"],
      kritisch: ["gg. you need more than that", "gg. your defense needs work", "gg, but that was too easy", "gg. predictable kickoffs"],
      feindlich: ["next", "scoreboard", "go back to free play", "that's what happens when you talk"],
    },
    // the user lost the 1v1
    duel_lost: {
      nett: ["gg, you earned it", "gg! you were better today", "gg wp, well played", "fair result. gg"],
      cool: ["gg. rematch soon", "gg", "gg. noted", "gg. back to free play"],
      elegant: ["gg. you were the better player today", "gg. credit to you, well played", "gg. i'll learn from that one", "gg. a deserved win"],
      mutig: ["enjoy it. the rematch is mine", "run it back", "one win. i want the rematch", "next time it's me"],
      kritisch: ["gg. lucky bounces but ok", "gg. your kickoffs won it, nothing else", "gg. the 50s went your way all day", "gg. the score flatters you"],
      feindlich: ["enjoy your one win", "lucky. gg i guess", "don't get used to it", "one 1v1. relax"],
    },
    // a post about a ranked game
    ranked: {
      nett: ["gg! always fun to run into you in queue", "gg, see you on the ladder", "good games. queue again sometime?", "gg wp, that was fun"],
      cool: ["ranked is ranked", "gg. back in queue", "the grind continues", "gg. next game"],
      elegant: ["gg. the ladder is better with you on it", "good games, respect", "gg. always a test against you", "gg. see you at the top"],
      mutig: ["queue up again", "see you at the top of the ladder", "next time we meet, same story", "the ladder is mine this season"],
      kritisch: ["it's ranked. relax", "one game of ranked means nothing", "let's see that in an official", "ranked isn't the bracket"],
      feindlich: ["imagine posting about ranked", "go back to casual", "touch grass", "nobody cares about your ranked games", "[won]free elo, thanks"],
    },
    // a transfer rumour about the user
    rumour: {
      nett: ["happy where i am", "all focus on my team right now", "thanks for the interest, but i'm good here", "my focus is on this season"],
      cool: ["no comment", "can't say anything", "you'll know when you know", "interesting"],
      elegant: ["i'm fully committed to my team", "rumours are rumours. my focus is the next series", "respect to every club, but i'm focused here", "when there's news, you'll hear it from me"],
      mutig: ["never say never", "maybe. maybe not", "the market knows what it wants", "big things coming either way"],
      kritisch: ["fake news", "who are your sources, the comments?", "zero truth to this", "nice clickbait"],
      feindlich: ["make stuff up somewhere else", "stop inventing stories", "your sources are trash", "clown journalism"],
    },
    // anything else: answers that fit any post (never thanks for praise that was not given)
    neutral: {
      nett: ["all good, have a good one", "take care", "good luck this week", "see you around"],
      cool: ["noted", "ok", "interesting", "fair"],
      elegant: ["respect. see you on the pitch", "noted, with respect", "all the best", "we'll talk on the pitch"],
      mutig: ["watch this space", "see you in the bracket", "more to come", "stay tuned"],
      kritisch: ["not sure about that", "we'll see", "hm. not convinced", "that's one way to see it"],
      feindlich: ["who asked?", "ok and?", "nobody cares", "next"],
    },
  },
};
