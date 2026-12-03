// Tab Realm: koninkrijk, beleid, besluiten, gevangenen, oorlogen en betrekkingen.
import Box from '@mui/material/Box';
import Grid from '@mui/material/Grid';
import Stack from '@mui/material/Stack';
import Typography from '@mui/material/Typography';
import Table from '@mui/material/Table';
import TableHead from '@mui/material/TableHead';
import TableBody from '@mui/material/TableBody';
import TableRow from '@mui/material/TableRow';
import TableCell from '@mui/material/TableCell';
import TableContainer from '@mui/material/TableContainer';
import { SectionCard, KV, Lines, Empty, NUM, toneColor } from '../components/bits.jsx';
import { WarnIcon } from '../components/icons.js';
import { useApp } from '../context.js';
import { T } from '../text.js';
import { isNum, has, obj, arr, strs, txt, str, n, signed } from '../format.js';
import { warInfo } from '../model.js';

const mark = (
  <WarnIcon sx={{ fontSize: 18, color: 'warning.main', flexShrink: 0 }} aria-label={T.realm.open} />
);

export default function Realm() {
  const { snap } = useApp();
  const wi = warInfo(snap);
  const k = wi.kingdom;
  const kname = wi.kname; // tekst of null; een object als naam telt als geen koninkrijk
  const rel = obj(snap.relations);
  const friends = arr(rel.friends).slice(0, 10);
  const enemies = arr(rel.enemies).slice(0, 10);
  const policies = strs(snap.policies);
  const decisions = strs(snap.decisions);
  const prisoners = arr(snap.prisonerHeroes);
  const role = k.isRuler === true ? T.realm.ruler : obj(snap.clan).isMercenary === true ? T.realm.mercenary : kname ? T.realm.vassal : null;
  const strong = (r) => isNum(r.strength) && isNum(k.strength) && r.strength > k.strength * 1.25;
  const rows = (kname ? [{ name: T.realm.you(kname), ruler: k.ruler, fiefs: k.fiefs, strength: k.strength, armies: k.armies, own: true }] : []).concat(wi.mine);
  const relLines = (list, tone) => list.map((r, i) => ({ key: i, main: txt(r.name), sub: str(r.faction), right: isNum(r.value) ? signed(r.value) : '', tone }));

  return (
    <Grid container spacing={2} alignItems="flex-start">
      <Grid item xs={12} md={5}>
        <Stack spacing={2}>
          <SectionCard title={kname || T.realm.noKingdom} titleId="card-kingdom"
            subheader={kname ? [role, str(k.ruler) ? T.realm.ruledBy(k.ruler) : null].filter(Boolean).join(' · ') : null}>
            {kname ? (
              <KV rows={[
                [T.realm.ruler, txt(k.ruler)],
                str(k.rulingClan) ? [T.realm.rulingClan, k.rulingClan] : null,
                [T.realm.clans, n(k.clans)],
                [T.realm.fiefs, n(k.fiefs)],
                [T.realm.strength, n(k.strength)],
                [T.realm.armies, n(k.armies)],
              ]} />
            ) : <Empty>{T.realm.noKingdomText}</Empty>}
          </SectionCard>
          {/* Beleid en besluiten horen bij een koninkrijk; zonder koninkrijk alleen tonen als er toch iets is. */}
          {kname || policies.length ? (
            <SectionCard title={T.realm.policies} subheader={policies.length ? n(policies.length) : null} titleId="card-policies">
              {has(snap.policies) ? <Lines items={policies.map((p, i) => ({ key: i, main: p }))} empty={T.realm.noPolicies} /> : <Empty />}
            </SectionCard>
          ) : null}
          {kname || decisions.length ? (
            <SectionCard title={T.realm.decisions} titleId="card-decisions">
              {has(snap.decisions) ? <Lines items={decisions.map((d, i) => ({ key: i, main: d, icon: mark }))} empty={T.realm.noDecisions} /> : <Empty />}
            </SectionCard>
          ) : null}
          <SectionCard title={T.realm.prisoners} titleId="card-prisoners">
            {has(snap.prisonerHeroes) ? <Lines items={prisoners.map((p, i) => ({ key: i, main: txt(p.name), sub: str(p.faction) }))} empty={T.realm.noPrisoners} /> : <Empty />}
          </SectionCard>
        </Stack>
      </Grid>
      <Grid item xs={12} md={7}>
        <Stack spacing={2}>
          <SectionCard title={T.realm.wars} noPad={wi.mine.length > 0} titleId="card-wars">
            {wi.mine.length ? (
              <TableContainer>
                <Table>
                  <TableHead>
                    <TableRow>
                      <TableCell>{T.realm.faction}</TableCell>
                      <TableCell align="right">{T.realm.fiefs}</TableCell>
                      <TableCell align="right">{T.realm.armies}</TableCell>
                      <TableCell align="right">{T.realm.strength}</TableCell>
                    </TableRow>
                  </TableHead>
                  <TableBody>
                    {rows.map((r, i) => (
                      <TableRow key={i} sx={{ '&:last-child td': { borderBottom: 0 } }}>
                        <TableCell>
                          <Typography variant="body2" sx={{ fontWeight: r.own ? 500 : 400, overflowWrap: 'anywhere' }}>{txt(r.name)}</Typography>
                          {str(r.ruler) ? <Typography variant="caption" color="text.secondary">{r.ruler}</Typography> : null}
                        </TableCell>
                        <TableCell align="right" sx={NUM}>{n(r.fiefs)}</TableCell>
                        <TableCell align="right" sx={NUM}>{n(r.armies)}</TableCell>
                        <TableCell align="right">
                          <Stack direction="row" spacing={0.5} alignItems="center" justifyContent="flex-end">
                            {strong(r) ? <WarnIcon sx={{ fontSize: 16, color: 'warning.main' }} aria-label={T.realm.stronger} /> : null}
                            <Typography variant="body2" sx={{ ...NUM, color: toneColor(strong(r) ? 'warn' : null) }}>{n(r.strength)}</Typography>
                          </Stack>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </TableContainer>
            ) : <Empty>{kname ? T.realm.atPeace(kname) : T.realm.noWars}</Empty>}
          </SectionCard>
          <SectionCard title={T.realm.warsElsewhere} titleId="card-elsewhere">
            {wi.hasPairs ? <Lines items={wi.others.map((w, i) => ({ key: i, main: `${w.a} – ${w.b}` }))} empty={T.realm.noOtherWars} /> : <Empty />}
          </SectionCard>
          <SectionCard title={T.realm.relations} titleId="card-relations">
            {has(snap.relations) ? (
              <Box sx={{ display: 'grid', gap: 3, gridTemplateColumns: { xs: '1fr', sm: '1fr 1fr' } }}>
                <Box>
                  <Typography variant="overline" color="text.secondary" component="h3" sx={{ display: 'block' }}>{T.realm.friends}</Typography>
                  <Lines items={relLines(friends, 'up')} empty={T.none} />
                </Box>
                <Box>
                  <Typography variant="overline" color="text.secondary" component="h3" sx={{ display: 'block' }}>{T.realm.enemies}</Typography>
                  <Lines items={relLines(enemies, 'down')} empty={T.none} />
                </Box>
              </Box>
            ) : <Empty />}
          </SectionCard>
        </Stack>
      </Grid>
    </Grid>
  );
}
