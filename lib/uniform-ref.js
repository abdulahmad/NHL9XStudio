/**
 * nhluniforms.com reference pictures for League jerseys (server.js api/uniform-ref; Abdul 2026-12-21). A season's team page
 * (https://www.nhluniforms.com/SEASON/NICK.html) shows the team's jerseys that season: one picture of the home, away and
 * alternate jerseys in rows (480 wide) and a picture for each special. The season's own index page names its team pages (the
 * names change: MightyDucks, Senators / SenatorsNEW, Flames / FlamesCGY, NorthStars / Stars), so a team's page is the first of
 * its names the index has. Pages and pictures are kept in a cache folder; nothing of the site's goes into the repo.
 */
'use strict';
const fs = require('fs');
const path = require('path');

const SITE = 'https://www.nhluniforms.com';
// a team's letters (today's and NHL 94 / NHL 95 PC's) -> the names its nhluniforms page has had, newest first
const NAMES = {
  ANA: ['Ducks', 'MightyDucks'], ANH: ['Ducks', 'MightyDucks'], BOS: ['Bruins'], BUF: ['Sabres'], CAR: ['Hurricanes'],
  CBJ: ['BlueJackets'], CGY: ['Flames', 'FlamesCGY'], CHI: ['Blackhawks'], COL: ['Avalanche'], DAL: ['Stars', 'NorthStars'],
  DET: ['RedWings'], EDM: ['Oilers'], FLA: ['Panthers'], LAK: ['Kings'], LA: ['Kings'], MIN: ['Wild', 'NorthStars'],
  MTL: ['Canadiens'], NJD: ['Devils'], NJ: ['Devils'], NSH: ['Predators'], NYI: ['Islanders'], NYR: ['Rangers'],
  OTT: ['Senators', 'SenatorsNEW'], OTW: ['Senators', 'SenatorsNEW'], PHI: ['Flyers'], PIT: ['Penguins'], SEA: ['Kraken'],
  SJS: ['Sharks'], SJ: ['Sharks'], STL: ['Blues'], TBL: ['Lightning'], TB: ['Lightning'], TOR: ['MapleLeafs'],
  UTA: ['Mammoth', 'UtahHC', 'Utah'], VAN: ['Canucks'], VGK: ['GoldenKnights'], WPG: ['Jets'], WSH: ['Capitals'],
  HFD: ['Whalers'], QUE: ['Nordiques'], ARI: ['Coyotes'], ASE: ['AllStar', 'AllStarGame'], ASW: ['AllStar', 'AllStarGame'],
  WLD: ['AllStar', 'AllStarGame']
};
const SEASON = /^(19|20)\d\d-\d\d$/;
const PIC = /^\/[A-Za-z]+\/Images\/[A-Za-z0-9_-]+\.png$/;

async function get(cache, rel, text) {
  const file = path.join(cache, rel.replace(/^\//, '').replace(/\//g, '_'));
  if (fs.existsSync(file)) { const b = fs.readFileSync(file); return text ? b.toString('latin1') : b; }
  const r = await fetch(SITE + rel, { headers: { Accept: text ? 'text/html' : 'image/png,image/*' } });
  if (!r.ok) throw new Error('nhluniforms.com ' + rel + ': ' + r.status);
  const b = Buffer.from(await r.arrayBuffer());
  fs.mkdirSync(cache, { recursive: true }); fs.writeFileSync(file, b);
  return text ? b.toString('latin1') : b;
}
/** the team's page for a season and its pictures (the jersey rows first, then the specials) */
async function pictures(cache, season, team) {
  if (!SEASON.test(season)) throw new Error('No season ' + season);
  const names = NAMES[String(team).toUpperCase()]; if (!names) throw new Error('No nhluniforms.com name for ' + team);
  const index = await get(cache, '/' + season + '/' + season + '.html', true);
  const have = new Set([...index.matchAll(/href="\/?(?:\d{4}-\d\d\/)?([A-Za-z]+)\.html"/g)].map((m) => m[1]));
  const nick = names.find((n) => have.has(n)); if (!nick) throw new Error('No ' + team + ' page for ' + season + ' on nhluniforms.com');
  const rel = '/' + season + '/' + nick + '.html', html = await get(cache, rel, true);
  const imgs = [...new Set([...html.matchAll(/<img src="(\/[A-Za-z]+\/Images\/[A-Za-z0-9_-]+\.png)"/g)].map((m) => m[1]))];
  imgs.sort((a, b) => Number(/Special/.test(a)) - Number(/Special/.test(b)));
  return { page: SITE + rel, nick, images: imgs.map((p) => 'api/uniform-ref/img?p=' + encodeURIComponent(p)) };
}
/** one of the site's pictures (PNG bytes) */
async function picture(cache, p) {
  if (!PIC.test(p)) throw new Error('Not a picture of the site: ' + p);
  return get(cache, p, false);
}
module.exports = { NAMES, pictures, picture };
