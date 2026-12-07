import json
C='sports/basketball/leagues/'
H='http://sports.core.api.espn.com/v2/'
def tx(date, desc): return {'date': date, 'description': desc}
raw = {}
# ---- coaches (ESPN core, read Dec 7 2026) ----
def rec(i, name, summary, w, l, otw, otl):
    return {'id': str(i), 'name': name, 'type': name, 'summary': summary, 'displayValue': summary,
            'stats': [{'name': 'OTLosses', 'value': otl}, {'name': 'OTWins', 'value': otw}, {'name': 'losses', 'value': float(l)}, {'name': 'ties', 'value': 0.0}, {'name': 'wins', 'value': float(w)}]}
def season_doc(lg, y, cid, first, last, tid, extra=None):
    d = {'id': cid, 'firstName': first, 'lastName': last, 'team': {'$ref': f'{H}{C}{lg}/seasons/{y}/teams/{tid}?lang=en&region=us'}}
    d.update(extra or {}); return d
# JJ Redick, Lakers (no headshot in ESPN's record)
r = {'dateOfBirth': '1984-06-24T07:00Z', 'birthPlace': {'city': 'Cookeville', 'state': 'TN', 'country': 'USA'}, 'experience': 2,
     'person': {'$ref': f'{H}{C}nba/coaches/3024?lang=en&region=us'},
     'records': [{'team': {'$ref': f'{H}{C}nba/seasons/2027/teams/13?lang=en&region=us'}, 'record': {'$ref': f'{H}{C}nba/seasons/2027/types/2/coaches/3024/record?lang=en&region=us'}}]}
raw[C+'nba/seasons/2027/coaches/3024'] = season_doc('nba', 2027, '3024', 'JJ', 'Redick', 13, r)
raw[C+'nba/seasons/2026/coaches/3024'] = season_doc('nba', 2026, '3024', 'JJ', 'Redick', 13, {'experience': 2})
raw[C+'nba/seasons/2025/coaches/3024'] = season_doc('nba', 2025, '3024', 'JJ', 'Redick', 13, {'experience': 2})
raw[C+'nba/coaches/3024'] = {'id': '3024', 'firstName': 'JJ', 'lastName': 'Redick', 'dateOfBirth': '1984-06-24T07:00Z', 'experience': 2,
    'careerRecords': [{'$ref': f'{H}{C}nba/coaches/3024/record/{i}?lang=en&region=us'} for i in (0, 2, 3)],
    'coachSeasons': [{'$ref': f'{H}{C}nba/seasons/{y}/coaches/3024?lang=en&region=us'} for y in (2025, 2026, 2027)]}
raw[C+'nba/coaches/3024/record/0'] = rec(0, 'Total', '126-76-0', 126, 76, 4.0, 1.0)
raw[C+'nba/coaches/3024/record/2'] = rec(2, 'Regular Season', '121-66-0', 121, 66, 3.0, 1.0)
raw[C+'nba/coaches/3024/record/3'] = rec(3, 'Post Season', '5-10-0', 5, 10, 1.0, 0.0)
raw[C+'nba/seasons/2027/types/2/coaches/3024/record'] = rec(2, 'Regular Season', '18-5-0', 18, 5, 1.0, 0.0)
# Nick Nurse, 76ers (ESPN sends a coach headshot)
hs = {'href': 'https://a.espncdn.com/i/headshots/nba/coaches/65/52085.jpg', 'alt': 'Nick Nurse'}
n = {'dateOfBirth': '1967-07-24T07:00Z', 'birthPlace': {'city': 'Carroll', 'state': 'IA', 'country': 'USA'}, 'headshot': hs, 'experience': 8,
     'person': {'$ref': f'{H}{C}nba/coaches/52085?lang=en&region=us'},
     'records': [{'team': {'$ref': f'{H}{C}nba/seasons/2027/teams/20?lang=en&region=us'}, 'record': {'$ref': f'{H}{C}nba/seasons/2027/types/2/coaches/52085/record?lang=en&region=us'}}]}
raw[C+'nba/seasons/2027/coaches/52085'] = season_doc('nba', 2027, '52085', 'Nick', 'Nurse', 20, n)
for y, t in ((2026, 20), (2025, 20), (2024, 20), (2023, 28)):
    raw[C+f'nba/seasons/{y}/coaches/52085'] = season_doc('nba', y, '52085', 'Nick', 'Nurse', t, {'headshot': hs})
raw[C+'nba/coaches/52085'] = {'id': '52085', 'firstName': 'Nick', 'lastName': 'Nurse', 'dateOfBirth': '1967-07-24T07:00Z', 'headshot': hs, 'experience': 8,
    'careerRecords': [{'$ref': f'{H}{C}nba/coaches/52085/record/{i}?lang=en&region=us'} for i in (0, 2, 3)],
    'coachSeasons': [{'$ref': f'{H}{C}nba/seasons/{y}/coaches/52085?lang=en&region=us'} for y in (2024, 2025, 2026, 2027, 2014, 2015, 2016, 2018, 2019, 2020, 2021, 2022, 2023)]}
raw[C+'nba/coaches/52085/record/0'] = rec(0, 'Total', '395-330-0', 395, 330, 21.0, 21.0)
raw[C+'nba/coaches/52085/record/2'] = rec(2, 'Regular Season', '364-301-0', 364, 301, 18.0, 20.0)
raw[C+'nba/coaches/52085/record/3'] = rec(3, 'Post Season', '31-29-0', 31, 29, 3.0, 1.0)
raw[C+'nba/seasons/2027/types/2/coaches/52085/record'] = rec(2, 'Regular Season', '18-6-0', 18, 6, 0.0, 0.0)
# Becky Hammon, Aces (between seasons: the 2026 record, no headshot, no team)
raw[C+'wnba/seasons/2026/coaches/14'] = {'id': '14', 'firstName': 'Becky', 'lastName': 'Hammon', 'dateOfBirth': '1977-03-11T08:00Z',
    'person': {'$ref': f'{H}{C}wnba/coaches/14?lang=en&region=us'}}
# Jon Scheyer, Duke
raw[C+'mens-college-basketball/seasons/2027/coaches/31709'] = {'id': '31709', 'firstName': 'Jon', 'lastName': 'Scheyer', 'dateOfBirth': '1987-08-24T07:00Z',
    'birthPlace': {'city': 'Northbrook', 'state': 'IL', 'country': 'USA'}, 'experience': 0,
    'person': {'$ref': f'{H}{C}mens-college-basketball/coaches/31709?lang=en&region=us'},
    'team': {'$ref': f'{H}{C}mens-college-basketball/seasons/2027/teams/150?lang=en&region=us'},
    'records': [{'team': {'$ref': f'{H}{C}mens-college-basketball/seasons/2027/teams/150?lang=en&region=us'}, 'record': {'$ref': f'{H}{C}mens-college-basketball/seasons/2027/types/2/coaches/31709/record?lang=en&region=us'}}]}
# ---- transactions (site.api.espn.com .../transactions?team=<id>&limit=100) ----
S = 'site/basketball/'
raw[S+'nba/transactions?team=13&limit=100'] = {'team': {'id': '13', 'abbreviation': 'LAL'}, 'count': 9, 'pageIndex': 1, 'pageSize': 100, 'pageCount': 1, 'transactions': [
    tx('2026-09-18T07:00Z', 'Waived F Anton Watson.'), tx('2026-07-19T07:00Z', 'Signed F Ziairie Williams to a contrac.'),
    tx('2026-07-12T07:00Z', 'Re-signed G Austin Reaves to a contract.'), tx('2026-07-08T07:00Z', 'Acquired C Walker Kessler from Utah in exchange for draft consideration.'),
    tx('2026-07-07T07:00Z', 'Acquired G Jaden Hardy from Washington in exchange for draft considerations.'), tx('2026-04-12T07:00Z', 'Re-signed G Nick Smith Jr. to a contract.'),
    tx('2026-04-10T07:00Z', 'Waived G Kobe Bufkin.'), tx('2026-02-05T08:00Z', 'Acquired G Luke Kennard from Atlanta in exchange for G Gabe Vincent and a 2032 second-round pick.'),
    tx('2026-01-13T08:00Z', 'Signed G Kobe Bufkin to a 10-day contract.')]}
raw[S+'nba/transactions?team=14&limit=100'] = {'team': {'id': '14', 'abbreviation': 'MIA'}, 'count': 9, 'pageIndex': 1, 'pageSize': 100, 'pageCount': 1, 'transactions': [
    tx('2026-09-22T07:00Z', 'Claimed G Bez Mbeng off waivers. Signed G Pelle Larsson to a veteran contract extension.'), tx('2026-08-27T07:00Z', 'Signed C Nick Richards to a contract.'),
    tx('2026-07-16T07:00Z', 'Re-signed C Vladislav Goldin to a two-way contract.'),
    tx('2026-07-06T07:00Z', "Re-signed F Andrew Wiggins to a veteran extension. Acquired Fs Giannis Antetokounmpo and Bobby Portis from the Milwaukee Bucks in exchange for Gs Tyler Herro, Jaime Jaquez Jr. and Kasparas Jakucionis, C Kel'el Ware and draft considerations. Signed G Tim Hardaway Jr. to a contract."),
    tx('2026-07-03T07:00Z', 'Signed Tre Donaldson to a two-way contract.'), tx('2026-07-02T07:00Z', 'Re-signed F Simone Fontecchio to a contract.'),
    tx('2026-04-11T07:00Z', 'Re-signed G Jahmir Young to a rest-of-season contract.'), tx('2026-04-10T07:00Z', 'Waived G Terry Rozier.'),
    tx('2026-02-18T08:00Z', 'Signed F Myron Gardner to a rest-of-season contract and G Trevor Keels to a two-way contract.')]}
raw[S+'wnba/transactions?team=17&limit=100'] = {'team': {'id': '17', 'abbreviation': 'LV'}, 'count': 3, 'pageIndex': 1, 'pageSize': 100, 'pageCount': 1, 'transactions': [
    tx('2026-08-29T07:00Z', 'Signed C Kalani Brown to a rest-of-season hardship contract.'), tx('2026-07-07T07:00Z', 'Signed G/F Justine Pissott to a rest-of-season contract. Waived G Chennedy Carter.'),
    tx('2026-04-10T07:00Z', "Signed C A'ja Wilson to a three-year supermax contract.")]}
# ---- Duke: last season's athletes and a few of their records ----
M = 'mens-college-basketball'
ids = ['2020491','5041935','5041937','71594','5105337','5341547','71370','5061585','71633','4711256','5154115','4873107','71624','71656','71492','4701230','5144124','71601','5179684','4873209','5287474','4888720','4432321','5107141','5144150','5210407']
raw[C+M+'/seasons/2026/teams/150/athletes?limit=200'] = {'count': 26, 'pageIndex': 1, 'pageSize': 200, 'pageCount': 1, 'items': [{'$ref': f'{H}{C}{M}/seasons/2026/athletes/{i}?lang=en&region=us'} for i in ids]}
def ath(y, i, full, first, last, exp, pos, tid, lg=M, extra=None):
    d = {'id': i, 'firstName': first, 'lastName': last, 'fullName': full, 'displayName': full,
         'headshot': {'href': f'https://a.espncdn.com/i/headshots/{lg}/players/full/{i}.png', 'alt': full}, 'position': {'abbreviation': pos},
         'team': {'$ref': f'{H}{C}{"nba" if lg == "nba" else M}/seasons/{y}/teams/{tid}?lang=en&region=us'}}
    if exp: d['experience'] = {'displayValue': exp}
    d.update(extra or {}); return d
raw[C+M+'/seasons/2026/athletes/5041935'] = ath(2026, '5041935', 'Cameron Boozer', 'Cameron', 'Boozer', 'Freshman', 'F', 150)
raw[C+M+'/seasons/2027/athletes/5041935'] = ath(2027, '5041935', 'Cameron Boozer', 'Cameron', 'Boozer', 'Freshman', 'F', 150, extra={'active': False, 'proAthlete': {'$ref': f'{H}{C}nba/athletes/5041935?lang=en&region=us'}})
raw[C+'nba/athletes/5041935'] = ath(2027, '5041935', 'Cameron Boozer', 'Cameron', 'Boozer', None, 'F', 29, lg='nba', extra={'active': True})
raw[C+M+'/seasons/2026/athletes/5041937'] = ath(2026, '5041937', 'Cayden Boozer', None, None, 'Sophomore', 'G', 150)
raw[C+M+'/seasons/2026/athletes/4711256'] = ath(2026, '4711256', 'Caleb Foster', 'Caleb', 'Foster', 'Senior', 'G', 150)
for v in raw.values():
    for k in [k for k, x in v.items() if x is None]: del v[k]
head = ('/* RIVL next fixtures: raw ESPN answers for next/people.js (round 12, stream R), keyed by address without host. Read\n'
        '   Dec 7 2026 through the browser (ESPN core coaches and records, site transactions?team=, core rosters and athletes);\n'
        '   trimmed to the keys people.js reads. Built by next/tools/build-people-fixtures.py. */\n')
open(__import__('os').path.join(__import__('os').path.dirname(__file__), '..', 'fixtures', 'people.js'), 'w').write(head + 'RVFIX.raw = Object.assign(RVFIX.raw || {}, ' + json.dumps(raw, ensure_ascii=False) + ');\nRVFIX.rawPeople = true;\n')
print(len(raw))
