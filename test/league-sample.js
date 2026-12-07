/**
 * A made-up league for the league tests (no game's data): 20 teams, 18 playing for the cup and two All-Star teams,
 * each with 2 goalies, 9 forwards, 6 defensemen, lines and home / away palettes. { 'teams.csv': text, ... }.
 */
const RATINGS = 14;
function makeLeague() {
  const art = 'BOS BUF CGY CHI DET EDM HFD LA DAL MTL NJ NYI NYR OTW PHI PIT QUE STL'.split(' ');
  const teams = art.map((a, i) => ({ abbr: 'T' + String.fromCharCode(65 + i), city: 'City ' + (i + 1), art: a, conf: i % 2 ? 'east' : 'west' }))
    .concat([{ abbr: 'ASE', city: 'All-Stars', art: 'ASE', conf: '' }, { abbr: 'ASW', city: 'All-Stars', art: 'ASW', conf: '' }]);
  const r = (n) => Array.from({ length: RATINGS }, (_, k) => (n + k) % 12).join(',');
  const f = {
    'rosters.ini': '# a made-up league\nname = Test League\nplayoff_teams = 18\n',
    'teams.csv': 'team,city,nickname,arena,conference,art,rating\n' + teams.map((t, i) => [t.abbr, t.city, 'Nick' + i, 'Arena ' + i, t.conf, t.art, 50 + i].join(',')).join('\n') + '\n',
    'goalies.csv': 'team,number,name,weight,agility,speed,off_awareness,def_awareness,puck_control,unused1,glove_hand,unused2,unused3,stick_right,stick_left,glove_right,glove_left,start\n',
    'players.csv': 'team,pos,number,name,weight,agility,speed,off_awareness,def_awareness,shot_power,checking,handed_fighting,stick_handling,shot_accuracy,endurance,shoot_or_pass,pass_accuracy,aggressiveness\n',
    'lines.csv': 'team,line,G,LD,RD,LW,C,RW,X\n',
    'colours.csv': 'team,palette,colours\n'
  };
  for (const t of teams) {
    f['goalies.csv'] += [t.abbr, 30, 'Goalie ' + t.abbr + ' A', r(1), 12].join(',') + '\n' + [t.abbr, 31, 'Goalie ' + t.abbr + ' B', r(2), 4].join(',') + '\n';
    for (let k = 0; k < 15; k++) f['players.csv'] += [t.abbr, k < 9 ? 'F' : 'D', k + 2, 'Player ' + t.abbr + ' ' + k, r(k)].join(',') + '\n';
    for (const [l, i] of [['SC1', 0], ['SC2', 3], ['CHK', 6]]) f['lines.csv'] += [t.abbr, l, 30, 11 + (i % 6), 12 + (i % 6), 2 + i, 3 + i, 4 + i, 2].join(',') + '\n';
    f['colours.csv'] += t.abbr + ',home,0EEE 0666 0000 024E 0222 0444 088C 066A 0040 0260 0240 0AAA 0EEE 0444 048C 0A84\n';
    f['colours.csv'] += t.abbr + ',away,0EEE 0666 0000 024E 0222 0444 088C 066A 0040 0260 0240 0222 0444 0000 048C 0A84\n';
  }
  return f;
}
module.exports = { makeLeague };
