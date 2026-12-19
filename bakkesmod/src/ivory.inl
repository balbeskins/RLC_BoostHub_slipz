const bool ranked=p.event.rfind("Ranked ",0)==0;
const float scale=std::min(u,sw/1220.f)*0.92f;
auto X=[&](float x){return cx+x*scale;};
auto Y=[&](float y){return y*scale;};
auto sat=[](float x){return std::clamp(x,0.f,1.f);};
auto ease=[&](float x){x=1-sat(x);return 1-x*x*x;};
const auto ink=rgb(0x12161e),white=rgb(0xffffff),gold=rgb(0xffce72);
auto plate=[&](float a,float b,float y,float h,float k,ImU32 col){
    slab(dl,X(a-k/2),X(b-k/2),Y(y),Y(y+h),Y(k),col,col);
};
// The preview's embedded Saira face. Metrics are in thousandths of an em.
struct Glyph {int code,x,y,advance;};
static constexpr Glyph glyphs[]={
#include "race.inc"
};
void* race=boardLogo("IvorySaira.png");
auto label=[&](float px,float x,float y,float maxW,const std::string& str,ImU32 color,float tracking=-.035f){
    if(str.empty() || px<=0)return;
    const Glyph* letters[256];
    int count=0;
    float width=0;
    const char* end=str.data()+str.size();
    for(auto at=str.data();at<end && count<256;){
        unsigned int cp;
        int n=ImTextCharFromUtf8(&cp,at,end);
        if(n<=0)break;
        at+=n;
        auto g=std::lower_bound(std::begin(glyphs),std::end(glyphs),int(cp),
            [](const Glyph& a,int c){return a.code<c;});
        if(!race || g==std::end(glyphs) || g->code!=int(cp)){
            Text f;
            auto text=font(0,px*scale/u*1.35f).fit(str,Y(maxW),&f);
            f.centre(dl,X(x),Y(y),text,color,false);
            return;
        }
        letters[count++]=g;
        width+=g->advance*.001f+tracking;
    }
    if(!count)return;
    width-=tracking;
    px=std::min(px,maxW/width);
    x-=width*px/2;
    const float unit=px/94.f;
    float top=y+px*.344f-101*unit;
    dl->PushTextureID(race);
    for(int j=0;j<count;j++){
        auto& g=*letters[j];
        if(g.code!=32)dl->AddImage(race,{X(x-10*unit),Y(top)},{X(x+118*unit),Y(top+136*unit)},
            {g.x/2048.f,g.y/2048.f},{(g.x+128)/2048.f,(g.y+136)/2048.f},color);
        x+=px*(g.advance*.001f+tracking);
    }
    dl->PopTextureID();
};
const auto now=nowMs();
const float goal=live.goal<0?100.f:(now-live.goalAt)*.001f;
const float ot=live.otAt?(now-live.otAt)*.001f:100.f;
const float finish=live.finalAt?(now-live.finalAt)*.001f:-1.f;
const bool final=finish>=0 && side[0].score!=side[1].score;
const bool flash=goal<2.45f && !final;
const float edge=ranked?446:581;
const float bar=ranked?17:48;
const float mid=bar+35;
std::string info=board::upper(p.event);
if(!p.round.empty())info+=(info.empty()?"":"   /   ")+board::upper(p.round);
side[0].col=0x1262cf;
side[1].col=0xcb4900;
boardBottom_=Y(bar+81+(need&&!ranked?37:0));
// Cover the original scorebug behind the gutters.
if(!final){
    trap(dl,X(-164),X(164),Y(0),Y(bar),Y(-31),ink);
    plate(-195,195,bar,96-bar,0,ink);
}
if((!final || finish<.38f) && (!flash || goal<.294f || goal>2.156f)){
    int start=dl->VtxBuffer.Size;
    if(!ranked){
        float w=std::clamp(34.f+info.size()*6.25f,146.f,350.f);
        trap(dl,X(-w+14),X(w-14),Y(0),Y(37),Y(-14),ink);
        label(17,0,19,2*w-52,info,white,.1f);
    }
    for(int i=0;i<2;++i){
        Side& t=side[i];
        float d=i?1.f:-1.f;
        auto block=[&](float a,float b,ImU32 c){plate(i?a:-b,i?b:-a,bar,70,-17.5f*d,c);};
        block(215,edge,rgb(t.col));
        block(215,edge-9,ink);
        block(116,209,rgb(t.col));
        const float logo=edge-46;
        crest(dl,t,{X(d*logo),Y(mid)},Y(ranked?26:28),font(2,20));
        label(ranked?26:21,d*(edge+176)/2,mid+1,edge-326,t.name,white);
        const float bump=i==live.goal?1+.32f*sat(1-std::abs(goal-2.62f)/.24f):1.f;
        label(52*bump,d*162,mid,84,std::to_string(t.score-int(i==live.goal && goal<.45f && !final)),white,-.05f);
        if(need && !ranked){
            float step=std::min(47.5f,318.f/need);
            auto stripe=[&](float a,float b,float y,float h,ImU32 c){plate(i?a:-b,i?b:-a,y,h,-h*.25f*d,c);};
            stripe(226,240+step*need,bar+70,18,ink);
            for(int j=0;j<need;j++){
                float a=234+(need-1-j)*step;
                stripe(a,a+step-4,bar+74,9,rgb(j<t.wins?(i?0xff9556:0x528fe0):0x444956));
            }
        }
    }
    const float pulse=1+.15f*sat(std::min(ot/.24f,(.75f-ot)/.51f));
    trap(dl,X(-85*pulse),X(85*pulse),Y(mid-46*pulse),Y(mid+46*pulse),Y(-24*pulse),live.ot?rgb(0xce1735):white);
    plate(-109*pulse,109*pulse,mid+46*pulse-4,4,0,live.ot?rgb(0xff8592):gold);
    label((live.ot?40:48)*pulse,0,mid,170*pulse,clockText,live.ot?white:ink,-.05f);
    if(!ranked && need){
        trap(dl,X(-109),X(109),Y(mid+46),Y(mid+83),Y(16),live.ot?rgb(0xaa0d2b):ink);
        label(17,0,mid+65,174,(live.ot?"OT / ":"")+gmLine,live.ot?white:gold,.1f);
    }
    if(flash){
        float alpha=1-sat(std::min(goal,2.45f-goal)/.294f);
        for(int j=start;j<dl->VtxBuffer.Size;j++){
            auto& v=dl->VtxBuffer[j];
            v.col=(v.col&0xffffff)|(ImU32((v.col>>24)*alpha)<<24);
        }
    }
    if(final){
        float k=sat((finish-.17f)/.21f);
        for(int j=start;j<dl->VtxBuffer.Size;j++){
            auto& v=dl->VtxBuffer[j];
            v.pos.x=cx+(v.pos.x-cx)*(1-.9f*k);
            v.pos.y=Y(mid)+(v.pos.y-Y(mid))*(1-.4f*k);
            v.col=(v.col&0xffffff)|(ImU32((v.col>>24)*(1-k))<<24);
        }
    }
}
auto shine=[&](float t,float w,float y,float h){
    if(t<=0 || t>=1)return;
    const float x=w*(3.2f*t-1.6f);
    dl->PushClipRect({X(-w+35),Y(y)},{X(w-35),Y(y+h)},true);
    for(int j=-12;j<12;++j)plate(x+j*12,x+(j+1)*12,y,h,36,rgb(0xffffff,.34f*(1-std::abs(j)/12.f)));
    dl->PopClipRect();
};
if(flash){
    const Side& team=side[live.goal];
    const float k=ease(std::min(goal,2.45f-goal)/.27f);
    float h=ranked?98.f:166.f,y=0-(1-k)*1.15f*h;
    trap(dl,X(-edge),X(edge),Y(y),Y(y+h),Y(.08f*edge),rgb(team.col));
    if(!ranked){
        dl->AddQuadFilled({X(-edge),Y(y)},{X(-195),Y(y)},{X(-230),Y(y+h)},{X(-edge*.92f),Y(y+h)},rgb(0xede9e2));
    }
    const float land=ease((goal-.12f)/.38f),nameIn=ease((goal-.21f)/.38f);
    float center=y+h*.5f;
    if(land>0){
        crest(dl,team,{X((ranked?-280.f:-394.f)-80*(1-land)),Y(center)},Y(land*(ranked?40:54)),font(2,30));
        label(66,(ranked?-100:25)-105*(1-land),center,215,"GOAL",rgb(0xffffff,land),-.06f);
    }
    float sep=ranked?14:163;
    plate(sep,sep+3,center-19,38,0,rgb(0xffffff,nameIn));
    label(25,sep+(ranked?155:186)-40*(1-nameIn),center,ranked?245:315,team.name,rgb(0xffffff,nameIn),0);
    shine((goal-.1f),edge,y,h);
}
if(ot<2.15f && !flash && !final){
    float k=ease(std::min(ot,2.15f-ot)/.33f),w=237*(.3f+.7f*k),y=mid+96;
    trap(dl,X(-w),X(w),Y(y),Y(y+58),Y(18),rgb(0xc50c30,k));
    for(int i=-3;i<4;i++)plate(i*17-6,i*17+2,y,58,18,rgb(0xd3183a,k));
    label(30,0,y+29,w*1.65f,"OVERTIME",rgb(0xffffff,k),.17f);
    boardBottom_=Y(y+58);
}
if(final){
    const int finalStart = dl->VtxBuffer.Size;
    int i=side[1].score>side[0].score;
    const auto& t=side[i];
    bool series=need && t.wins+1>=need;
    float time=finish-(series?.78f:.25f);
    const float y=115;
    if(series){
        float lift=(finish-.18f)/1.12f;
        if(lift>0 && lift<1){
            float r=41*std::min(ease(lift/.35f),sat(1.35f-lift)),cy=y+40-116*lift;
            trap(dl,X(-r),X(r),Y(cy-r),Y(cy+.45f*r),Y(.55f*r),gold);
            plate(-r*.12f,r*.12f,cy,r,0,gold);
            plate(-r*.56f,r*.56f,cy+r,r*.22f,0,gold);
            for(float d:{-1.f,1.f})dl->AddCircle({X(d*r*.77f),Y(cy-r*.44f)},Y(r*.47f),gold,18,Y(4));
        }
    }
    for(int j=0;j<(series?95:30);++j){
        float v=(finish-.26f-.015f*(j%32))/(series?2.45f:.98f);
        if(v<0 || v>1)continue;
        float x=(j%2?1:-1)*v*(360+j*53%510),cy=y+v*(v*445-230-j*71%300);
        plate(x-3,x+3,cy,14,9*std::sin(v*18+j),rgb(j%3?0xffce72:t.col,sat((1-v)*4)));
    }
    if(time>0){
        float k=ease(time/.53f),w=460*k,h=98*(.17f+.83f*ease((time-.16f)/.37f));
        float a=y-h/2;
        float title=ease((finish-(series?.87f:.54f))/.4f);
        float fy=a-40*title;
        trap(dl,X(-242),X(242),Y(fy),Y(fy+40),Y(-20),series?gold:ink);
        label(21,0,fy+21,445,series?"SERIES WINNER":need?("GAME "+std::to_string(p.game)+" WINNER"):"MATCH WINNER",series?ink:white,.2f);
        trap(dl,X(-w),X(w),Y(a),Y(a+h),Y(w*.06f),rgb(t.col));
        if(w>240){
            dl->AddQuadFilled({X(-w),Y(a)},{X(-.36f*w),Y(a)},{X(-.42f*w),Y(a+h)},{X(-.94f*w),Y(a+h)},rgb(0xede9e2));
            float stamp=sat((time-.18f)/.53f),arrive=ease((time-.27f)/.45f);
            if(stamp>0)crest(dl,t,{X(-.68f*w),Y(y)},Y(43*(1+1.3f*(1-stamp)*std::cos(stamp*6))),font(2,22));
            label(43,133+(i?410:-410)*(1-arrive),y,520,t.name,rgb(0xffffff,arrive));
            shine((time-.54f)/.83f,w,a,h);
        }
        float drop=ease((finish-(series?1.42f:.7f))/.45f);
        if(drop>0){
            float b=y+49;
            trap(dl,X(-336),X(336),Y(b),Y(b+48*drop),Y(19),ink);
            std::string result=std::to_string(series?t.wins+1:t.score)+" - "+std::to_string(series?side[1-i].wins:side[1-i].score);
            trap(dl,X(-93),X(93),Y(b),Y(b+48*drop),Y(12),series?gold:white);
            label(34*drop,0,b+24*drop,140,result,ink);
            label(18*drop,-202,b+24*drop,193,series?"SERIES":live.ot?"OT "+clockText:"FINAL",white,.09f);
            label(18*drop,202,b+24*drop,194,"VS  "+side[1-i].name,white);
        }
        boardBottom_=Y(256);
    }
    if(finish > 3.72f){
        const float fadeOut = sat((4.2f - finish) / 0.48f);
        const float liftOut = Y(24.f * (1.f - fadeOut));
        for(int j = finalStart; j < dl->VtxBuffer.Size; ++j){
            auto& v = dl->VtxBuffer[j];
            v.pos.y -= liftOut;
            v.col = (v.col & 0xffffffu) | (ImU32(((v.col >> 24) & 0xffu) * fadeOut) << 24);
        }
    }
}
