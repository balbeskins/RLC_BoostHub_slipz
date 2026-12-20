#pragma once
#include <string>
#include <vector>

inline std::vector<std::string> quickWords(const std::string& lang) {
	if (lang == "rus" || lang == "ru")
		return {"Я беру!","Бей!","Я в защите...","Твой мяч!","Неплохо!","Отличный пас!","Спасибо!","Вот это сейв!","Нееет!","Ого!","Почти!","Ладно.","Прости!","Без проблем.","$#@%!","Упс...","gg","Хорошо сыграно.","Было весело!","Вот это игра!","Информация","Комплименты","Реакции","Извинения","После матча"};
	if (lang == "deu" || lang == "de" || lang == "ger")
		return {"Ich hab ihn!","Schieß!","Ich verteidige...","Deiner.","Sehr schön!","Toller Pass!","Danke!","Was für eine Parade!","Neeeein!","Wow!","Knapp!","Okay.","Sorry!","Kein Problem.","$#@%!","Ups...","gg","Gut gespielt.","Das hat Spaß gemacht!","Was für ein Spiel!","Information","Komplimente","Reaktionen","Entschuldigungen","Nach dem Spiel"};
	if (lang == "fra" || lang == "fr" || lang == "fre")
		return {"Je l'ai !","Tire !","Je défends...","À toi.","Bien joué !","Belle passe !","Merci !","Quel arrêt !","Noooon !","Waouh !","Pas loin !","D'accord.","Désolé !","Pas de problème.","$#@%!","Oups...","gg","Bien joué.","C'était sympa !","Quel match !","Informations","Compliments","Réactions","Excuses","Après-match"};
	if (lang == "esn" || lang == "es" || lang == "esm" || lang == "spa")
		return {"¡Voy yo!","¡Tira!","Defendiendo...","Toda tuya.","¡Buena!","¡Gran pase!","¡Gracias!","¡Qué parada!","¡Noooo!","¡Guau!","¡Por poco!","Vale.","¡Lo siento!","No pasa nada.","$#@%!","Uy...","gg","Bien jugado.","¡Fue divertido!","¡Qué partido!","Información","Cumplidos","Reacciones","Disculpas","Fin del partido"};
	if (lang == "ita" || lang == "it")
		return {"Ci penso io!","Tira!","Difendo...","Tua.","Bella!","Bel passaggio!","Grazie!","Che parata!","Noooo!","Wow!","Quasi!","Ok.","Scusa!","Nessun problema.","$#@%!","Ops...","gg","Ben giocato.","È stato divertente!","Che partita!","Informazioni","Complimenti","Reazioni","Scuse","Fine partita"};
	if (lang == "ptb" || lang == "por" || lang == "pt")
		return {"É minha!","Chuta!","Defendendo...","Toda sua.","Boa!","Belo passe!","Obrigado!","Que defesa!","Nããão!","Uau!","Quase!","Ok.","Desculpa!","Sem problemas.","$#@%!","Opa...","gg","Bem jogado.","Foi divertido!","Que jogo!","Informações","Elogios","Reações","Desculpas","Fim de jogo"};
	if (lang == "pol" || lang == "pl")
		return {"Mam ją!","Strzelaj!","Bronię...","Twoja.","Nieźle!","Świetne podanie!","Dzięki!","Co za obrona!","Nieeee!","Wow!","Było blisko!","Okej.","Przepraszam!","Nie ma sprawy.","$#@%!","Ups...","gg","Dobra gra.","Było fajnie!","Co za mecz!","Informacje","Komplementy","Reakcje","Przeprosiny","Po meczu"};
	if (lang == "jpn" || lang == "ja")
		return {"任せろ！","シュートだ！","ディフェンスする...","任せた。","ナイス！","ナイスパス！","ありがとう！","ナイスセーブ！","いやだー！","すごい！","惜しい！","了解。","ごめん！","問題ない。","$#@%!","おっと...","gg","いい試合だった。","楽しかった！","なんて試合だ！","情報","称賛","リアクション","謝罪","試合後"};
	if (lang == "kor" || lang == "ko")
		return {"내가 할게!","슛해!","수비 중...","맡길게.","멋져!","좋은 패스!","고마워!","멋진 선방!","안 돼!","와!","아깝다!","알겠어.","미안해!","괜찮아.","$#@%!","이런...","gg","잘했어.","재밌었어!","멋진 경기였어!","정보","칭찬","반응","사과","경기 후"};
	if (lang == "trk" || lang == "tur" || lang == "tr")
		return {"Bende!","Şut çek!","Savunmadayım...","Sende.","Güzel!","Harika pas!","Teşekkürler!","Ne kurtarış!","Hayııır!","Vay!","Çok yakındı!","Tamam.","Üzgünüm!","Sorun değil.","$#@%!","Hay aksi...","gg","İyi oyundu.","Eğlenceliydi!","Ne maçtı!","Bilgi","İltifatlar","Tepkiler","Özürler","Maç sonu"};
	return {"I got it!","Take the shot!","Defending...","All yours.","Nice one!","Great pass!","Thanks!","What a save!","Noooo!","Wow!","Close one!","Okay.","Sorry!","No problem.","$#@%!","Whoops...","gg","Well played.","That was fun!","What a game!","Information","Compliments","Reactions","Apologies","Post-game"};
}
