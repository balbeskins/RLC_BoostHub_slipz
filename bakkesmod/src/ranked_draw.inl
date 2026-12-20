// Native ranked full-time view. The same draw list is used in Rocket League and the DX11 preview.
void drawRanked(ImDrawList* dl, const DrawIn& in, DrawOut& out) {
    const auto& pr = *in.profile;
    const auto& r = pr.report;
    const auto& st = *in.st;
    const auto& nx = *in.next;
    const auto& user = r.people.front();
    Snap sn = *in.snap;
    const bool aero = false;
    const bool nexus = in.nexus != nullptr;
    const float width = nexus ? 1600.f : 1920.f, height = nexus ? 900.f : 1080.f;
    const float s = std::min(in.W/width,in.H/height), a = in.anim;
    const float x0 = (in.W-width*s)/2, y0 = (in.H-height*s)/2;
    const uint32_t accent = aero ? 0xd6c6ff : 0xc8ff36, ink = 0xf6f6ff, muted = aero ? 0xb9aecf : 0x929eab;
    const uint32_t panel = aero ? 0x191626 : 0x0d1014, bg = aero ? 0x100e1e : 0x080a0c;
    sn.cols[0] = aero ? 0x91ceff : 0x59c8ff;
    sn.cols[1] = aero ? 0xffae7d : 0xff7849;
    sn.names[0] = "Blue"; sn.names[1] = "Orange";
    auto body = in.design ? in.design : in.fonts.semi;
    auto mono = in.mono ? in.mono : in.fonts.light;
    auto display = in.display ? in.display : in.fonts.black;
    auto pt = [&](float x,float y){return V(x0+x*s,y0+y*s);};
    auto hit = [&](float x,float y,float w,float h){
        return in.mouse.x >= pt(x,y).x && in.mouse.x <= pt(x+w,y).x && in.mouse.y >= pt(x,y).y && in.mouse.y <= pt(x,y+h).y;
    };
    auto box = [&](float x,float y,float w,float h,uint32_t color,float opacity=1.f,float rad=0.f){
        dl->AddRectFilled(pt(x,y),pt(x+w,y+h),col(color,opacity*a),rad*s);
    };
    auto cardBg = [&](float x,float y,float w,float h){
        box(x,y,w,h,panel,aero?.87f:.96f,aero?26.f:0.f);
        dl->AddRect(pt(x,y),pt(x+w,y+h),col(0xffffff,.12f*a),aero?26*s:0);
    };
    auto txt = [&](float x,float y,float px,uint32_t color,const std::string& str,ImFont* f=nullptr,int align=0,float maxW=0.f){
        if (!f) f=body;
        if (!f) return;
        if (str.find_first_of("\xD0\xD1")!=std::string::npos) f=in.fonts.body;
        px = std::max(px * 1.18f, 13.5f);
        auto t=maxW>0?ellipsize(f,px*s,str,maxW*s):str;
        auto pos=pt(x,y);
        pos.x-=align*textW(f,px*s,t)*.5f;
        text(dl,f,px*s,pos,col(color,a),t);
    };
    auto pic = [&](void* image,float x,float y,float w){
        if(image) dl->AddImage(image,pt(x,y),pt(x+w,y+w),V(0,0),V(1,1),col(0xffffff,a));
    };
    auto logo = [&](int i,float x,float y,float w){
        if(i>=0 && i<int(in.logos.size())) pic(in.logos[i],x,y,w);
        else icon(dl,Icon::Trophy,pt(x+w/2,y+w/2),w*.72f,col(accent,a),s);
    };
    const int win = sn.score[0]==sn.score[1] ? -1 : sn.score[0]>sn.score[1]?0:1;
    const bool won = win==sn.myTeam;
    int mvp=-1, top=1, best=-1, fast=0;
    int totals[2][4]={};
    std::vector<int> index(sn.players.size(),-1);
    std::vector<bool> used(r.people.size());
    // PRIs are sorted by score. Match exact names before assigning a renamed bot to a remaining slot.
    for(int pass=0;pass<2;++pass) for(size_t i=0;i<sn.players.size();++i){
        auto& p=sn.players[i];
        if(index[i]>=0) continue;
        for(size_t j=0;j<r.people.size();++j){
            const auto& q=r.people[j];
            if(used[j] || q.me!=p.me || q.team!=(p.team==sn.myTeam?0:1)) continue;
            if(!pass && !p.me && q.name!=p.name) continue;
            index[i]=int(j); used[j]=true;
            for(auto& m:sn.marks) if(m.team==p.team) {
                if(m.who==p.name) m.who=q.name;
                if(m.assist==p.name) m.assist=q.name;
            }
            p.name=q.name;
            break;
        }
    }
    for(size_t i=0;i<sn.players.size();++i){
        auto& p=sn.players[i];
        if(p.team==win && p.score>best) best=p.score,mvp=int(i);
        top=std::max(top,p.score);
        auto& t=totals[p.team==1];
        t[0]+=p.score;t[1]+=p.shots;t[2]+=p.saves;t[3]+=int(std::round(p.boostUsed));
    }
    // Preserve native goal and save marks when the RLBot observer was absent or stopped early.
    std::vector<Moment> events=r.moments;
    std::vector<bool> matched(events.size());
    for(const auto& m:sn.marks){
        if(m.stat!=Stat::Goal && m.stat!=Stat::Save) continue;
        int found=-1;
        float nearest=6.f;
        for(int i=0;i<int(matched.size());++i){
            auto& e=events[i];
            if(matched[i] || e.team!=m.team || e.goal!=(m.stat==Stat::Goal)) continue;
            if(std::abs(e.at-m.t)<nearest) nearest=std::abs(e.at-m.t),found=i;
        }
        if(found<0) events.push_back({m.who,m.assist,m.team,m.speed,m.t,m.stat==Stat::Goal});
        else {
            auto& e=events[found];matched[found]=true;
            if(!e.speed) e.speed=m.speed;
            if(e.assist.empty()) e.assist=m.assist;
            if(!m.who.empty()) e.who=m.who;
        }
    }
    if(sn.ot || r.ot) events.push_back({"Overtime","",-1,0,300.f,false});
    std::stable_sort(events.begin(),events.end(),[](auto& l,auto& b){return l.at<b.at;});
    float duration=300.f;
    sn.marks.clear();
    for(auto& e:events){
        duration=std::max(duration,e.at);
        if(e.goal){
            fast=std::max(fast,e.speed);
            sn.marks.push_back({Stat::Goal,e.team,0,0,e.who,e.at});
            sn.marks.back().assist=e.assist;
            sn.marks.back().speed=e.speed;
        }
    }
    const auto delta=(r.delta>0?"+":"")+std::to_string(r.delta);
    const auto rankMMR=std::to_string(user.mmr)+" MMR";
    if (nexus) {
        // The first 900 pixels are the fixed chrome from the export. The strip below
        // contains the ten score glyphs and both verdicts. All values are live.
        auto sprite = [&](float x,float y,float w,float h,float u,float v,float uw,float vh,uint32_t tint=0xffffff){
            dl->AddImage(in.nexus,pt(x,y),pt(x+w,y+h),V(u/1600.f,v/1050.f),V((u+uw)/1600.f,(v+vh)/1050.f),col(tint,a));
        };
        auto outline = [&](float x,float y,float w,float h,uint32_t c,float opacity){
            dl->AddRect(pt(x,y),pt(x+w,y+h),col(c,opacity*a));
        };
        auto number = [](int v){return std::to_string(v);};
        auto stamp = [&](float seconds){
            int t=int(std::max(0.f,seconds)), elapsed=t>300?t-300:t;
            return std::string(t>300?"+":"")+(elapsed<600?"0":"")+clockText(elapsed);
        };
        if(in.hidden){
            bool overUnhide = hit(14,370,39,39);
            out.showHover = overUnhide;
            box(14,370,39,39,panel,.92f);
            if(overUnhide) outline(14,370,39,39,accent,.9f);
            sprite(14,370,39,39,14,370,39,39);
            if(overUnhide){
                box(60,375,112,29,accent);
                txt(70,382,13,bg,"SHOW UI",mono);
            }
            if(in.click && overUnhide) out.toggleHide=true;
            return;
        }
        dl->AddRectFilled(V(0,0),V(in.W,in.H),col(bg,a));
        sprite(0,0,1600,900,0,0,1600,900);
        const float u=won?1100.f:1346.f;
        sprite(457,118,242,73,u,900,242,73);
        sprite(132,158,215,52,u,978,215,52);
        // Cover the baked-in Aero switch pill in the Nexus header sprite
        box(340,14,84,40,0x0b0d10);
        const auto mode=board::upper(pr.title);
        txt(605,29,9,muted,mode,mono);
        if(in.avatar) pic(in.avatar,1405,16,36);else logo(0,1405,16,36);
        txt(1451,18,15,ink,user.name,body,0,104);
        txt(1451,36,13,0x8995a0,rankMMR,mono);
        if(in.click && hit(1382,0,218,69)) out.clickedPage=1;
        txt(116,111,8,muted,"SESSION // "+r.id,mono,0,188);
        txt(410,111,8,muted,((sn.ot||r.ot)?"OT_":"FT_")+(duration<600?"0":std::string())+clockText(int(duration)),mono,2);
        for(int team=0;team<2;team++){
            const auto digits=number(sn.score[team]);
            const float scale=digits.size()==1?1.f:1.55f/float(digits.size());
            const float x=team?384.f:158.f;
            for(size_t i=0;i<digits.size();++i){
                float at=x+(float(i)-.5f*float(digits.size()-1))*83.f*scale;
                sprite(at-55*scale,308-75*scale,110*scale,150*scale,110.f*(digits[i]-'0'),900,110,150,team?0xff9b77:0xc4eaff);
            }
        }
        txt(158,413,9,0xa4adb4,r.rank,mono,0,249);
        txt(158,432,35,ink,number(user.mmr));
        txt(160+textW(body,35*s,number(user.mmr))/s,453,9,muted,"MMR",mono);
        if(r.delta)txt(410,446,16,r.delta>0?accent:sn.cols[1],delta,body,2);
        const float f=r.hi>r.lo?std::clamp(float(user.mmr-r.lo)/(r.hi-r.lo),0.f,1.f):1;
        box(158,476,252*f,3,accent);
        txt(158,485,8,muted,r.hi>r.lo?number(r.hi-user.mmr)+" MMR TO NEXT RANK":user.code,mono);
        icon(dl,Icon::Car,pt(136,710),12*s,col(accent,a),s);
        txt(148,705,9,accent,mode,mono);
        txt(130,757,8,muted,number(r.today)+" GAMES TODAY",mono);
        const std::string metrics[]={number(sn.score[0])+":"+number(sn.score[1]),fast?number(fast):"-",delta};
        for(int i=0;i<3;i++){
            const float x=1418.f+i*69.f;
            txt(x,102,27,ink,metrics[i],body,1);
            txt(x,135,8,muted,i==0?"FINAL SCORE":i==1?"BEST KM/H":"MMR",mono,1);
        }
        for(int i=0;i<4;i++){
            float x=454.f+i*280.f;
            bool on=int(st.page)==i, over=hit(x,207,280,40);
            if(i)box(x,207,1,40,ink,.07f);
            if(on||over)box(x,207,280,40,accent,on?.035f:.06f);
            if(on)box(x,245,280,2,accent);
            txt(x+140,220,12,on?accent:muted,board::upper(pageLabel(Page(i),in.de)),mono,1);
            if(in.click&&over)out.clickedPage=i;
        }
        if(st.page==Page::Result){
            icon(dl,Icon::Bars,pt(459,274),10*s,col(accent,a),s);
            txt(470,267,12,muted,"PLAYER PERFORMANCE",mono);
            txt(1574,267,12,muted,"SCORE / CONTRIBUTION",mono,2);
            float y=285;
            for(size_t i=0;i<sn.players.size();i++,y+=62){
                const auto& p=sn.players[i];
                const uint32_t team=p.team?0xff7849:0x59c8ff;
                bool over=hit(454,y,1120,57);
                box(454,y,1120,57,0x101317);
                outline(454,y,1120,57,ink,.075f);
                box(455,y+1,2,55,team);
                if(over)box(454,y,1120,57,team,.08f);
                txt(468,y+25,8,muted,"0"+number(int(i)+1),mono);
                logo(index[i],501,y+8,41);
                txt(553,y+10,20,ink,p.name,body,0,381);
                if(index[i]>=0){
                    const auto& q=r.people[index[i]];
                    txt(553,y+32,14,0xaab2c1,number(q.mmr)+" MMR · "+q.code+(int(i)==mvp?" // MVP":""),mono,0,382);
                }
                txt(963,y+23,7,muted,"IMPACT",mono);
                box(963,y+41,327,3,ink,.10f);
                box(963,y+41,327.f*std::clamp(float(p.score)/top,0.f,1.f),3,p.team?team:accent);
                txt(1361,y+15,28,ink,number(p.score),body,2);
                box(1370,y+15,1,27,ink,.08f);
                const int values[]={p.goals,p.assists,p.saves,p.shots};
                for(int j=0;j<4;j++){
                    const float x=1394.f+j*47.5f;
                    txt(x,y+15,15,ink,number(values[j]),body,1);
                    txt(x,y+34,8,muted,j==0?"G":j==1?"A":j==2?"SV":"SH",mono,1);
                }
                if(over && in.click)out.clickedPlayer=int(i),out.clickedPage=1;
            }
            y+=8;
            box(454,y,1120,86,0x0c0f12);
            outline(454,y,1120,86,ink,.08f);
            icon(dl,Icon::Target,pt(474,y+21),10*s,col(accent,a),s);
            txt(485,y+14,13,accent,"SELECTED EVENT",mono);
            box(744,y+41,782,1,0x282e35);
            txt(1552,y+38,8,muted,(duration<600?"0":std::string())+clockText(int(duration)),mono,1);
            const Moment* selected=events.empty()?nullptr:&events.back();
            float positions[]={0,0,0}, hover=-1;
            for(const auto& e:events){
                float x=744+782*std::clamp(e.at/duration,0.f,1.f);
                int lane=x-positions[0]>18?0:x-positions[1]>18?1:2;
                positions[lane]=x;
                float cy=y+41+(lane==1?-20.f:lane==2?20.f:0.f);
                bool over=hit(x-9,cy-9,18,18);
                if(over)selected=&e,hover=x;
                const auto c=e.team<0?ink:e.team?0xff7849u:0x59c8ffu;
                const auto center=pt(x,cy);
                if(e.team<0){
                    ImVec2 diamond[]={pt(x-10,cy),pt(x,cy-10),pt(x+10,cy),pt(x,cy+10)};
                    dl->AddConvexPolyFilled(diamond,4,col(panel,a));
                    dl->AddPolyline(diamond,4,col(ink,a),true,s);
                    dl->AddCircleFilled(center,2.4f*s,col(ink,a),10);
                }else{
                    const bool on=over||&e==&events.back();
                    if(on)dl->AddCircleFilled(center,12*s,col(accent,.13f*a),24);
                    dl->AddRectFilled(pt(x-8,cy-8),pt(x+8,cy+8),col(panel,a),e.goal?8*s:3*s);
                    dl->AddRect(pt(x-8,cy-8),pt(x+8,cy+8),col(on?accent:c,a),e.goal?8*s:3*s);
                    dl->AddRectFilled(pt(x-3,cy-3),pt(x+3,cy+3),col(c,a),e.goal?3*s:0);
                    if(on)txt(x,cy+13,9,ink,stamp(e.at),mono,1);
                }
            }
            if(selected){
                const auto& e=*selected;
                const auto line=stamp(e.at)+(e.team<0?" · ":e.goal?" · Goal · ":" · Save · ")+e.who;
                std::string details=e.team<0?"Golden goal":sn.names[e.team];
                if(!e.assist.empty())details+=" / Assist · "+e.assist;
                if(e.speed>0)details+=" / ~"+number(e.speed)+" km/h";
                txt(469,y+39,15,ink,line,body,0,260);
                txt(469,y+60,14,0xabb4bd,details,mono,0,264);
                if(hover>=0){
                    float x=std::min(hover-95.f,1190.f);
                    box(x,y-66,375,63,panel);
                    outline(x,y-66,375,63,accent,.8f);
                    txt(x+12,y-58,17,ink,line,body,0,350);
                    txt(x+12,y-32,14,muted,details,mono,0,350);
                }
            }else txt(469,y+39,13,muted,"No recorded events");
        }else{
            DrawIn page=in;page.snap=&sn;page.fonts.semi=body;
            const float k=s*.94f;
            page.H=1080*k;
            drawPage(dl,page,out,pt(434,0).x,pt(0,153).y,1160*s,730*s,k);
        }
        const auto list=items(Context::Post,pr,false,st.searching);
        auto action=[&](Action target,bool over){
            for(int i=0;i<int(list.size());i++)if(list[i].action==target && list[i].enabled){
                if(over && in.mouseMoved)out.hoverFocus=i;
                if(over && in.click)out.clicked.push_back(target);
                return st.focus==i;
            }
            return false;
        };
        const bool next=pr.canSearch && !st.searching;
        const Action primary=next?Action::SearchAgain:Action::ToHub;
        // Matching slanted "BACK TO THE HUB" button cleanly aligned to the left of "NEXT MATCH"
        const bool hubOver = hit(1024, 827, 250, 73);
        const bool hubFocus = action(Action::ToHub, hubOver);
        {
            const ImVec2 hq[4] = {pt(1040, 827), pt(1284, 827), pt(1269, 900), pt(1025, 900)};
            dl->AddConvexPolyFilled(hq, 4, col(hubOver || hubFocus ? 0x222916 : 0x13171d, .96f * a));
            const ImVec2 he[5] = {hq[0], hq[1], hq[2], hq[3], hq[0]};
            dl->AddPolyline(he, 5, col(hubOver || hubFocus ? accent : 0x3a434e, a), false, 1.5f * s);
            txt(1056, 842, 10, hubOver || hubFocus ? accent : muted, "EXIT POST-MATCH", mono);
            txt(1056, 860, 16, ink, "BACK TO THE HUB");
        }
        const bool focus=action(primary,hit(1288,827,254,73));
        if(!focus)box(1289,827,253,73,bg,.16f);
        txt(1297,845,9,0x485720,next?"REQUEUE WHEN READY":"RETURN TO BOOSTHUB",mono);
        txt(1297,859,18,0x11160a,board::upper(label(primary,in.de)));
        if(hit(1542,827,58,73)){
            box(1542,827,58,73,ink,.09f);
            if(in.click)out.clicked.push_back(Action::ToHub);
        }
        txt(92,851,9,accent,mode,mono);txt(92,866,8,muted,"ROCKET LEAGUE",mono);
        if(st.searching || nx.stage==5){
            txt(350,853,17,accent,nx.stage==5?nx.sub:nx.stage==4?"MATCH FOUND":"SEARCHING  "+nextmatch::clock(in.now-nx.since),body);
        }else{
            icon(dl,Icon::Gauge,pt(358,864),11*s,col(muted,a),s);
            txt(370,859,9,muted,r.rank,mono);
            txt(570,859,9,muted,rankMMR,mono);
            txt(662,859,9,muted,number(int(events.size()))+" EVENTS",mono);
        }
        const char* labels[]={"BACK TO THE HUB","STATS","NEXT MATCH","SETTINGS","HIGHLIGHTS","HIDE UI"};
        // Unified expandable left rail (not a duplicate drawer)
        if (in.sideOpen) {
            box(0, 69, 256, 758, 0x0b0e12, .97f);
            outline(0, 69, 256, 758, accent, .35f);
            // Re-draw the icon column from the Nexus sprite inside the expanded rail
            sprite(14, 120, 39, 295, 14, 120, 39, 295);
            txt(66, 82, 11, accent, "NAVIGATION", mono);
        }
        const bool toggleOver = hit(14, 72, in.sideOpen ? 228.f : 39.f, 34);
        box(14, 72, 39, 34, in.sideOpen ? accent : panel, in.sideOpen ? .22f : .85f);
        outline(14, 72, 39, 34, in.sideOpen || toggleOver ? accent : ink, in.sideOpen || toggleOver ? .85f : .18f);
        txt(33.5f, 80, 12, in.sideOpen || toggleOver ? accent : muted, in.sideOpen ? "<" : ">", mono, 1);
        if (in.click && toggleOver) out.toggleSide = true;
        for(int i=0;i<6;i++){
            float y=i<4?120.f+i*45.f:325.f+(i-4)*45.f;
            bool over=in.sideOpen ? hit(10,y,236,39) : hit(14,y,39,39);
            bool on=false;
            if(i==0||i==2||i==3)on=action(i==0?Action::ToHub:i==2?Action::SearchAgain:Action::Settings,over);
            if(on&&i!=2)outline(14,y,39,39,accent,.8f);
            if (in.sideOpen) {
                if (over) box(10, y, 236, 39, accent, .15f);
                txt(66, y+11, 12, over || on ? accent : ink, labels[i], mono);
            } else if (over) {
                box(14,y,39,39,accent,.12f);
                box(60,y+5,182,29,accent);
                txt(70,y+10,12,bg,labels[i],mono);
            }
            if(over && in.click && (i==1||i==4))out.clickedPage=i==1?1:3;
            if(over && in.click && i==5)out.toggleHide=true;
        }
        return;
    }
    dl->AddRectFilled(V(0,0),V(in.W,in.H),col(bg,a));
    if(aero){
        if(in.arena) dl->AddImage(in.arena,pt(0,0),pt(1920,1080),V(0,0),V(1,1),col(0xffffff,.16f*a));
        dl->AddRectFilledMultiColor(pt(0,0),pt(1920,1080),col(0x8263db,.53f*a),col(0x2d1f6b,.22f*a),col(0xdf86ae,.47f*a),col(0x190f36,.2f*a));
    }else{
        for(float i=0;i<1920;i+=54) box(i,0,1,1080,ink,.025f);
        for(float i=0;i<1080;i+=54) box(0,i,1920,1,ink,.025f);
        box(0,0,1920,82,panel); box(0,81,1920,1,ink,.14f);
        box(0,82,80,900,panel);
        for(int i=0;i<4;i++){
            icon(dl,i==0?Icon::Trophy:i==1?Icon::Bars:i==2?Icon::Heat:Icon::Clock,pt(40,158+i*72.f),24*s,col(int(st.page)==i?accent:muted,a),s);
            if(in.click && hit(6,127+i*72.f,68,64)) out.clickedPage=i;
        }
    }
    txt(30,23,32,ink,"NEXUS / RL",display);
    txt(1812,17,21,ink,user.name,body,2,320);
    txt(1812,46,16,accent,rankMMR,mono,2);
    if(in.avatar) pic(in.avatar,1830,14,54);
    else logo(0,1830,14,54);
    const bool result=st.page==Page::Result;
    const float tx=aero?491.f:556.f, ty=aero?15.f:201.f, tw=aero?230.f:331.f;
    for(int i=0;i<4;++i){
        float x=tx+i*tw;bool active=int(st.page)==i;
        box(x,ty,tw-2,55,active?accent:panel,active?(aero?1.f:.09f):.86f,aero?28.f:0.f);
        if(active&&!aero) box(x,ty+52,tw-2,3,accent);
        txt(x+tw/2,ty+16,20,active?(aero?bg:accent):hit(x,ty,tw,55)?ink:muted,pageLabel(Page(i),in.de),body,1);
        if(in.click && hit(x,ty,tw,55)) out.clickedPage=i;
    }
    if(!aero){
        cardBg(110,110,415,838);
        txt(139,138,16,muted,board::upper(pr.title),mono);
        txt(499,138,16,muted,(r.ot||sn.ot)?"OVERTIME":"FULL TIME",mono,2);
        box(140,193,5,86,won?accent:sn.cols[1]);
        txt(165,181,46,ink,won?"VICTORY":"DEFEAT",display);
        txt(165,229,46,ink,"CONFIRMED",display);
        box(111,321,413,204,ink,.035f);
        for(int t=0;t<2;t++) txt(213+t*205.f,337,142,sn.cols[t],numText(sn.score[t]),in.fonts.hero,1,155);
        txt(318,401,38,muted,":",mono,1);
        logo(0,137,558,82);
        txt(236,558,18,ink,r.rank,body,0,268);
        txt(236,589,30,ink,rankMMR);
        if(r.delta) txt(496,593,24,r.delta>0?accent:sn.cols[1],delta,body,2);
        box(141,659,354,5,ink,.14f);
        const float frac=r.hi>r.lo?std::clamp(float(user.mmr-r.lo)/(r.hi-r.lo),0.f,1.f):1;
        box(141,659,354*frac,5,accent);
        txt(141,681,15,muted,r.hi>r.lo?numText(r.hi-user.mmr)+" MMR TO NEXT RANK":user.code,mono);
        box(135,814,365,109,bg);
        txt(153,834,15,accent,"// MATCH REPORT",mono);
        txt(153,866,24,ink,board::upper(pr.title));
        txt(556,106,16,accent,"// MATCH DEBRIEF",mono);
        txt(556,133,42,ink,won?"THE FINAL ADVANTAGE.":"THE FINAL SCORE.",display);
        const std::string metrics[]={numText(sn.score[0])+":"+numText(sn.score[1]),fast?numText(fast):"-",delta};
        for(int i=0;i<3;i++){
            txt(1510+147.f*i,112,36,ink,metrics[i],body,1);
            txt(1510+147.f*i,160,14,muted,i==0?"SCORE":i==1?"BEST KM/H":"MMR",mono,1);
        }
    }
    if(!result){
        float left=aero?170.f:536.f, width=aero?1580.f:1364.f;
        cardBg(left,aero?108.f:270.f,width,aero?830.f:570.f);
        DrawIn page=in;page.snap=&sn;page.H=s*1080;
        page.fonts.semi=body;
        const float scale=aero?s:s*.87f;
        page.H=scale*1080;
        drawPage(dl,page,out,pt(left,0).x,pt(0,aero?0.f:179.f).y,width*s,(aero?978.f:820.f)*scale,scale);
    }else if(!aero){
        txt(562,283,15,muted,"PLAYER PERFORMANCE",mono);
        txt(1870,283,15,muted,"SCORE  /  CONTRIBUTION",mono,2);
        const float step=std::min(100.f,500.f/std::max(1,int(sn.players.size())));
        for(size_t i=0;i<sn.players.size();++i){
            const auto& p=sn.players[i];float y=321+i*step,cy=y+(step-7)/2;
            auto color=sn.cols[p.team];
            box(556,y,1324,step-7,panel);
            box(556,y,4,step-7,color);
            txt(578,cy-10,16,muted,"0"+numText(int(i)+1),mono);
            logo(index[i],616,cy-29,58);
            txt(692,cy-26,24,ink,p.name,body,0,320);
            if(index[i]>=0){
                auto& q=r.people[index[i]];
                txt(692,cy+6,16,muted,numText(q.mmr)+" MMR  "+q.code,mono);
            }
            if(int(i)==mvp) txt(1002,cy-21,16,accent,"MVP",mono);
            txt(1100,cy-19,13,muted,"IMPACT",mono);
            box(1100,cy+9,300,4,ink,.09f);box(1100,cy+9,300.f*p.score/top,4,color);
            txt(1480,cy-21,36,ink,numText(p.score),display,1);
            int values[]={p.goals,p.assists,p.saves,p.shots};
            for(int j=0;j<4;j++){
                txt(1580+82.f*j,cy-25,24,ink,numText(values[j]),body,1);
                txt(1580+82.f*j,cy+8,14,muted,j==0?"G":j==1?"A":j==2?"SV":"SH",mono,1);
            }
            if(hit(556,y,1324,step-7)){
                box(556,y,1324,step-7,color,.09f);
                if(in.click) out.clickedPlayer=int(i),out.clickedPage=1;
            }
        }
    }else{
        cardBg(42,112,330,700);cardBg(393,112,1108,700);cardBg(1522,112,356,700);
        if(mvp>=0){
            auto& p=sn.players[mvp];
            txt(207,151,15,accent,"PLAYER OF THE MATCH",mono,1);
            if(p.me && in.avatar) pic(in.avatar,142,226,130);else logo(index[mvp],142,226,130);
            txt(207,388,34,ink,p.name,display,1,292);
            txt(207,466,62,ink,numText(p.score),display,1);
            txt(207,548,18,muted,"POINTS",mono,1);
            txt(207,626,20,ink,numText(p.goals)+" G   "+numText(p.assists)+" A   "+numText(p.saves)+" SV",body,1);
            txt(207,725,17,accent,thousands(int(p.boostUsed),false)+" BOOST USED",mono,1);
        }
        txt(946,143,17,muted,board::upper(pr.title),mono,1);
        txt(946,178,58,accent,won?"THAT'S A WIN!":"DEFEAT",display,1);
        for(int t=0;t<2;t++){
            float x=414+t*539.f;
            auto c=sn.cols[t];
            box(x,276,525,503,c,.07f,20);
            txt(x+19,302,24,c,sn.names[t]);
            txt(x+493,286,52,c,numText(sn.score[t]),display,2);
            txt(x+18,362,14,muted,"PLAYER",mono);
            for(int k=0;k<5;k++) txt(x+253+k*60,362,14,muted,k==0?"SCORE":k==1?"G":k==2?"A":k==3?"SV":"SH",mono,1);
            float y=403;
            for(size_t i=0;i<sn.players.size();i++){
                auto& p=sn.players[i];if(p.team!=t)continue;
                logo(index[i],x+10,y,45);
                txt(x+61,y,19,ink,p.name,body,0,156);
                if(index[i]>=0){
                    auto& q=r.people[index[i]];
                    txt(x+61,y+27,13,muted,numText(q.mmr)+" MMR "+q.code,mono);
                }
                int values[]={p.score,p.goals,p.assists,p.saves,p.shots};
                for(int k=0;k<5;k++) txt(x+253+k*60,y+9,20,k?muted:ink,numText(values[k]),body,1);
                if(hit(x,y,525,56) && in.click) out.clickedPlayer=int(i),out.clickedPage=1;
                y+=75;
            }
            for(int k=0;k<4;k++){
                txt(x+70+k*129,684,14,muted,k==0?"SCORE":k==1?"SHOTS":k==2?"SAVES":"BOOST USED",mono,1);
                txt(x+70+k*129,716,23,ink,numText(totals[t][k]),body,1);
            }
        }
        logo(0,1543,144,72);
        txt(1630,146,17,ink,r.rank,body,0,238);
        txt(1630,181,20,accent,rankMMR+"   "+delta);
        txt(1545,276,16,accent,"MATCH PULSE",mono);
        float y=331;
        for(auto it=events.rbegin();it!=events.rend() && y<765;++it,y+=60){
            txt(1545,y,16,muted,clockText(int(it->at)),mono);
            txt(1615,y,18,it->team<0?accent:sn.cols[it->team],it->who,body,0,231);
            txt(1615,y+24,14,muted,it->goal?"GOAL":it->team<0?"OT":"SAVE",mono);
        }
    }
    if(!aero || result){
        float left=aero?42.f:556.f;
        cardBg(left,849,1878-left,99);
        const float start=left+331, end=1813;
        box(start,896,end-start,2,ink,.18f);
        const Moment* selected=events.empty()?nullptr:&events.back();
        float hover=-1;
        float lanes[]={-100,-100,-100};
        for(auto& e:events){
            const float x=start+std::clamp(e.at/duration,0.f,1.f)*(end-start);
            const int lane=x-lanes[0]>21?0:x-lanes[1]>21?1:2;
            lanes[lane]=x;
            const float y=897.f+(lane==1?-24:lane==2?24:0);
            const uint32_t color=e.team<0?accent:sn.cols[e.team];
            const bool over=hit(x-11,y-11,22,22);
            if(over) selected=&e,hover=x;
            if(e.goal) dl->AddCircleFilled(pt(x,y),9*s,col(color,a),20);
            else if(e.team<0) txt(x,y-11,16,accent,"OT",mono,1);
            else box(x-7,y-7,14,14,color,1,2);
            if(over) dl->AddCircle(pt(x,y),13*s,col(ink,a),20,2*s);
        }
        txt(1852,887,14,muted,clockText(int(duration)),mono,1);
        txt(left+20,864,14,accent,"MATCH TIMELINE",mono);
        if(selected){
            const auto& e=*selected;
            std::string line=clockText(int(e.at))+"  "+(e.goal?"GOAL":e.team<0?"OT":"SAVE")+"  "+e.who;
            std::string details=e.team<0?"Golden goal":sn.names[e.team];
            if(!e.assist.empty()) details+="   Assist: "+e.assist;
            if(e.speed>0) details+="   ~"+numText(e.speed)+" km/h";
            txt(left+20,887,18,ink,line,body,0,295);
            txt(left+20,916,14,muted,details,body,0,302);
            if(hover>=0){
                float x=std::min(hover-90.f,1420.f);
                box(x,764,445,78,accent,1,9);
                txt(x+16,775,21,bg,line,body,0,410);
                txt(x+16,808,18,bg,details,body,0,410);
            }
        } else txt(left+20,896,17,muted,"No recorded events");
    }
    const auto list=items(Context::Post,pr,false,st.searching);
    if(!aero)box(0,977,1920,103,panel);
    else cardBg(465,971,990,93);
    txt(50,1014,17,muted,"LB / RB    TABS       LT / RT    PLAYER",mono);
    if(st.searching || nx.stage==5){
        const std::string stage=nx.stage==5?nx.sub:nx.stage==4?"MATCH FOUND":nx.stage==3?"SEARCHING  "+nextmatch::clock(in.now-nx.since):"STARTING SEARCH";
        txt(aero?1480.f:780.f,1011,20,accent,stage,body,0,390);
    }
    for(int i=0;i<int(list.size());i++){
        const auto& item=list[i];
        const bool next=item.action==Action::SearchAgain;
        float x=(aero?490.f:970.f)+(next?605.f:item.action==Action::ToHub?0.f:300.f),w=next?330.f:280.f;
        bool active=st.focus==i && item.enabled;
        if(hit(x,985,w,67) && item.enabled){
            if(in.mouseMoved) out.hoverFocus=i;
            if(in.click) out.clicked.push_back(item.action);
        }
        box(x,985,w,67,active?accent:ink,active?1.f:.065f,aero?34.f:0.f);
        const auto color=active?bg:item.enabled?ink:muted;
        icon(dl,iconOf(item.action),pt(x+35,1019),24*s,col(color,a),s);
        txt(x+58,1006,21,color,board::upper(label(item.action,in.de)),body,0,w-70);
    }
}
