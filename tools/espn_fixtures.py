import json
G_NBA=["gamesPlayed","avgMinutes","avgFouls","flagrantFouls","technicalFouls","ejections","doubleDouble","tripleDouble","minutes","rebounds","fouls","avgRebounds"]
OFF=["avgPoints","avgFieldGoalsMade","avgFieldGoalsAttempted","fieldGoalPct","avgThreePointFieldGoalsMade","avgThreePointFieldGoalsAttempted","threePointFieldGoalPct","avgFreeThrowsMade","avgFreeThrowsAttempted","freeThrowPct","avgAssists","avgTurnovers","points","fieldGoalsMade","fieldGoalsAttempted","threePointFieldGoalsMade","threePointFieldGoalsAttempted","freeThrowsMade","freeThrowsAttempted","assists","turnovers"]
DEF=["avgSteals","avgBlocks","steals","blocks"]
G_NCAAM=["gamesPlayed","avgMinutes","avgFouls","flagrantFouls","technicalFouls","ejections","doubleDouble","tripleDouble","PER","minutes","rebounds","fouls","avgRebounds"]
G_NCAAW=["gamesPlayed","avgMinutes","avgFouls","technicalFouls","ejections","doubleDouble","tripleDouble","PER","minutes","rebounds","fouls","avgRebounds"]
G_WNBA=["gamesPlayed","avgMinutes","doubleDouble","tripleDouble","PER","avgRebounds"]
OFF_WNBA=["points","avgPoints","avgFieldGoalsMade","avgFieldGoalsAttempted","fieldGoalPct","avgThreePointFieldGoalsMade","avgThreePointFieldGoalsAttempted","threePointFieldGoalPct","avgFreeThrowsMade","avgFreeThrowsAttempted","freeThrowPct","avgAssists","avgTurnovers"]
DEF_WNBA=["avgSteals","avgBlocks"]
HEAD={'nba':'nba','wnba':'wnba','ncaam':'mens-college-basketball','ncaaw':'womens-college-basketball'}
def ath(lk,id,first,last,pos,tid,tname,tshort,g,o,d):
    return {"athlete":{"id":id,"firstName":first,"lastName":last,"displayName":first+" "+last,"shortName":first[0]+". "+last,
        "headshot":{"href":f"https://a.espncdn.com/i/headshots/{HEAD[lk]}/players/full/{id}.png"},"position":{"abbreviation":pos},
        "teamId":tid,"teamName":tname,"teamShortName":tshort},
        "categories":[{"name":"general","values":g},{"name":"offensive","values":o},{"name":"defensive","values":d}]}
def season(y,label,typ=(2,"Regular Season")): return {"year":y,"displayName":label,"type":{"type":typ[0],"name":typ[1]}}
def answer(count,limit,cur,req,cats,aths):
    return {"pagination":{"count":count,"limit":limit,"page":1,"pages":-(-count//limit)},"athletes":aths,"currentSeason":cur,"requestedSeason":req,
        "categories":[{"name":n,"names":v} for n,v in cats]}
NBA_CATS=[("general",G_NBA),("offensive",OFF),("defensive",DEF)]
L={}
L["nba:2027:offensive.points:all"]=answer(490,3,season(2027,"2026-27"),season(2027,"2026-27"),NBA_CATS,[
 ath('nba',"3945274","Luka","Doncic","G","13","Lakers","LAL",[20.0,36.45,3.15,0.0,5.0,0.0,5.0,1.0,729.0,132.0,63.0,6.6],[36.3,11.65,25.45,45.7760009765625,4.65,13.15,35.361215472221375,8.35,9.65,86.52799987792969,7.85,5.0,726.0,233.0,509.0,93.0,263.0,167.0,193.0,157.0,100.0],[1.95,0.6,39.0,12.0]),
 ath('nba',"5104157","Victor","Wembanyama","F","24","Spurs","SA",[22.0,31.227272,2.0,0.0,0.0,0.0,17.0,0.0,687.0,268.0,44.0,12.181818],[31.40909,11.590909,21.40909,54.13999938964844,2.1363637,6.4545455,33.09859037399292,6.090909,7.818182,77.90699768066406,3.1363637,2.1363637,691.0,255.0,471.0,47.0,142.0,134.0,172.0,69.0,47.0],[1.4545455,3.7272727,32.0,82.0]),
 ath('nba',"4278073","Shai","Gilgeous-Alexander","G","25","Thunder","OKC",[21.0,34.142857,1.8095238,0.0,0.0,0.0,0.0,0.0,717.0,86.0,38.0,4.095238],[32.0,11.476191,24.190475,47.441001892089844,2.4285715,6.571429,36.95652186870575,6.6190476,7.952381,83.23400115966797,5.047619,2.142857,672.0,241.0,508.0,51.0,138.0,139.0,167.0,106.0,45.0],[0.85714287,0.85714287,18.0,18.0])])
L["nba:2026:offensive.avgPoints:q"]=answer(578,2,season(2027,"2026-27"),season(2026,"2025-26"),NBA_CATS,[
 ath('nba',"3945274","Luka","Doncic","G","13","Lakers","LAL",[64.0,35.765625,2.390625,0.0,17.0,0.0,34.0,8.0,2289.0,495.0,153.0,7.734375],[33.484375,10.828125,22.765625,47.5629997253418,3.96875,10.84375,36.59942448139191,7.859375,10.078125,77.98400115966797,8.28125,3.984375,2143.0,693.0,1457.0,254.0,694.0,503.0,645.0,530.0,255.0],[1.640625,0.53125,105.0,34.0]),
 ath('nba',"4278073","Shai","Gilgeous-Alexander","G","25","Thunder","OKC",[68.0,33.22059,2.0441177,0.0,3.0,0.0,8.0,0.0,2259.0,292.0,139.0,4.2941175],[31.132353,10.75,19.42647,55.33700180053711,1.6911764,4.382353,38.590604066848755,7.9411764,9.029411,87.947998046875,6.5882354,2.2205882,2117.0,731.0,1321.0,115.0,298.0,540.0,614.0,448.0,151.0],[1.3970588,0.7647059,95.0,52.0])])
L["wnba:2026:offensive.points:all"]=answer(238,2,season(2026,"2026",(4,"Off Season")),season(2026,"2026"),[("general",G_WNBA),("offensive",OFF_WNBA),("defensive",DEF_WNBA)],[
 ath('wnba',"3142191","Kelsey","Mitchell","G","5","Fever","IND",[44.0,32.5,0.0,0.0,None,1.7045455],[1086.0,24.681818,8.659091,17.0,50.936,3.0681818,6.818182,44.999998807907104,4.2954545,5.0454545,85.135,2.75,1.6363636],[1.0454545,0.11363637]),
 ath('wnba',"3149391","A'ja","Wilson","C","17","Aces","LV",[41.0,31.975609,19.0,0.0,None,9.365853],[1073.0,26.170732,9.219512,17.487804,52.72,0.9268293,2.292683,40.425533056259155,6.804878,7.878049,86.378,3.2195122,2.3658535],[1.4146341,1.9268292])])
L["ncaam:2027:offensive.points:all"]=answer(9124,1,season(2027,"2026-27"),season(2027,"2026-27"),[("general",G_NCAAM),("offensive",OFF),("defensive",DEF)],[
 ath('ncaam',"4432741","Dior","Johnson","G","2116","Knights","UCF",[9.0,33.666668,0.5555556,1.0,0.0,0.0,0.0,0.0,0.0,303.0,37.0,5.0,4.111111],[27.11111,8.555555,16.555555,51.67785286903381,2.2222223,5.3333335,41.66666567325592,7.7777777,8.666667,89.74359035491943,3.0,0.7777778,244.0,77.0,149.0,20.0,48.0,70.0,78.0,27.0,7.0],[1.1111112,0.0,10.0,0.0])])
L["ncaaw:2027:offensive.points:all"]=answer(7604,1,season(2027,"2026-27"),season(2027,"2026-27"),[("general",G_NCAAW),("offensive",OFF),("defensive",DEF)],[
 ath('ncaaw',"5311573","Mia","Pauldo","G","164","Scarlet Knights","RUTG",[11.0,32.636364,1.9090909,0.0,0.0,0.0,0.0,0.0,359.0,44.0,21.0,4.0],[23.272728,8.0,17.545454,45.59585452079773,2.3636363,5.909091,40.00000059604645,4.909091,5.7272725,85.71428656578064,5.181818,2.6363637,256.0,88.0,193.0,26.0,65.0,54.0,63.0,57.0,29.0],[3.2727273,0.18181819,36.0,2.0])])
T={"248":("Houston","Cougars","Houston","HOU"),"258":("Virginia","Cavaliers","Virginia","UVA"),"57":("Florida","Gators","Florida","FLA"),"356":("Illinois","Fighting Illini","Illinois","ILL"),"251":("Texas","Longhorns","Texas","TEX"),
   "41":("UConn","Huskies","UConn","CONN"),"26":("UCLA","Bruins","UCLA","UCLA"),"2579":("South Carolina","Gamecocks","South Carolina","SC"),"130":("Michigan","Wolverines","Michigan","MICH"),"97":("Louisville","Cardinals","Louisville","LOU"),"30":("USC","Trojans","USC","USC")}
def rk(cur,prev,pts,first,trend,tid,rec):
    loc,name,nick,ab=T[tid]
    return {"current":cur,"previous":prev,"points":pts,"firstPlaceVotes":first,"trend":trend,"team":{"id":tid,"location":loc,"name":name,"nickname":nick,"abbreviation":ab,"logo":f"https://a.espncdn.com/i/teamlogos/ncaa/500/{tid}.png"},"recordSummary":rec}
def poll(id,name,short,typ,date,ranks):
    return {"id":id,"name":name,"shortName":short,"type":typ,"occurrence":{"number":5,"type":"week","displayValue":"Week 5"},"date":date,"headline":f"2027 NCAA Basketball Rankings - {name} Week 5","shortHeadline":"2027 : Week 5","ranks":ranks}
R={"ncaam":{"rankings":[poll("1","AP Top 25","AP Poll","ap","2026-11-30T08:00Z",[rk(1,1,1497.0,58,"-","248","8-0"),rk(2,2,1375.0,2,"-","258","9-0"),rk(3,3,1335.0,0,"-","57","7-1"),rk(4,4,1325.0,0,"-","356","7-1"),rk(5,7,1226.0,0,"+2","251","8-0")]),
   poll("2","Coaches Poll","Coaches Poll","usa","2026-11-30T08:00Z",[rk(1,1,800.0,32,"-","248","8-0"),rk(2,2,739.0,0,"-","258","9-0"),rk(3,3,725.0,0,"-","57","7-1"),rk(4,4,699.0,0,"-","356","7-1"),rk(5,5,639.0,0,"-","251","8-0"),rk(15,7,368.0,0,"-8","41","4-2"),rk(15,9,368.0,0,"-6","26","7-1")])]},
 "ncaaw":{"rankings":[poll("1","AP Top 25","AP Poll","ap","2026-11-30T08:00Z",[rk(1,1,825.0,33,"-","2579","9-0"),rk(2,2,789.0,0,"-","130","7-0"),rk(3,3,748.0,0,"-","97","11-0"),rk(4,4,729.0,0,"-","30","7-1"),rk(5,6,677.0,0,"+1","251","8-0")]),
   poll("2","Coaches Poll","Coaches Poll","usa","2026-12-01T08:00Z",[rk(1,1,800.0,32,"-","2579","9-0"),rk(2,2,767.0,0,"-","130","8-0"),rk(3,3,728.0,0,"-","97","11-0"),rk(4,4,670.0,0,"-","30","7-1"),rk(5,6,663.0,0,"+1","251","8-0")])]}}
hdr='''/* RIVL next fixtures: raw ESPN answers for RV.leaders (past seasons, totals) and RV.standings (both college polls).
   Real answers read through a browser on 2026-12-05 and trimmed by hand to the fields RV reads; numbers are copied as
   ESPN sent them. Not generated by build-fixtures.mjs: written by tools/espn_fixtures.py, which holds the copied values.
   leaders[league:season:sort:q|all] = site.web.api.espn.com/apis/common/v3/sports/basketball/<league>/statistics/byathlete
     ?isqualified=<true|false>&sort=<sort>:desc&season=<season>&seasontype=2 (athletes cut to the first page shown).
   rankings[league] = site.api.espn.com/apis/site/v2/sports/basketball/<league>/rankings, polls cut to the ranks listed
     (the Coaches Poll numbers match sports.core.api.espn.com .../seasons/2027/types/2/weeks/5/rankings/2). */
'''
out=hdr+'RVFIX.espn = '+json.dumps({"leaders":L,"rankings":R},separators=(',',':'))+';\n'
import sys; open(sys.argv[1],'w').write(out)
