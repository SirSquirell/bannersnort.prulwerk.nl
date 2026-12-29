// Clanleden: de lijst van Clan > People, de details van een lid en de dialoog daarmee (ook op Now, Plans en Clan > Family).
import { useRef, useState } from 'react';
import Avatar from '@mui/material/Avatar';
import Box from '@mui/material/Box';
import LinearProgress from '@mui/material/LinearProgress';
import List from '@mui/material/List';
import ListItemAvatar from '@mui/material/ListItemAvatar';
import ListItemButton from '@mui/material/ListItemButton';
import ListItemText from '@mui/material/ListItemText';
import Stack from '@mui/material/Stack';
import Tooltip from '@mui/material/Tooltip';
import Typography from '@mui/material/Typography';
import { SectionCard, KV, Row, FocusBlocks, Empty, NUM } from './bits.jsx';
import DetailDialog from './DetailDialog.jsx';
import ShowAll from './ShowAll.jsx';
import { HealthIcon } from './icons.js';
import { T } from '../text.js';
import { isNum, obj, arr, txt, yes, n, plural, pct } from '../format.js';
import { memberRole, memberWhere } from '../model.js';
import { unspentOf } from '../people.js';
import { FOCUS_MAX, closestRoles } from '../companions.js';
import { useApp } from '../context.js';
import AddToPlan from './AddToPlan.jsx';

// Initialen uit een naam in elk schrift; namen komen uit het spel.
function initials(name) {
  const words = String(name || '').split(/\s+/).filter(Boolean);
  const caps = words.filter((w) => /^\p{Lu}/u.test(w)).slice(0, 2);
  const pick = caps.length ? caps : words.slice(0, 1);
  return pick.map((w) => Array.from(w)[0]).join('') || '?';
}

// rows: de uitkomst van peopleView.
const membersSub = (rows) => {
  const companions = rows.filter((r) => yes(r.m.isCompanion)).length;
  return plural(rows.length, 'member') + (companions ? ' · ' + plural(companions, 'companion') : '');
};

// Wat er van een lid in de lijst staat: naam, rol, plek en gezondheid. free: geen party en geen leengoed; unspent: iets te verdelen;
// role: de rol waar hij het dichtst bij zit (closestRoles).
function MemberBits({ r: { m, hp, hurt, free, unspent, role } }) {
  const down = yes(m.prisoner) || m.hp === 0;
  return (
    <>
      <ListItemAvatar sx={{ minWidth: 52 }}>
        <Avatar sx={{
          width: 36, height: 36, fontSize: '0.875rem', fontWeight: 500,
          bgcolor: yes(m.isMain) ? 'primary.main' : 'tint.bg',
          color: yes(m.isMain) ? 'primary.contrastText' : 'tint.on',
        }} aria-hidden="true">{initials(txt(m.name, ''))}</Avatar>
      </ListItemAvatar>
      <ListItemText
        primary={txt(m.name)}
        secondary={<><span>{memberRole(m)}</span><br /><span>{memberWhere(m, T.member.travelling)}</span>{free ? <Box component="span" sx={{ color: 'warning.main' }}>{` · ${T.member.free}`}</Box> : null}{unspent ? <Box component="span" sx={{ color: 'primary.main', fontWeight: 500 }}>{` · ${unspent.focus && role && role.room ? T.member.focusFor(role.skill) : unspent.focus || unspent.attributes ? T.member.hasPoints : T.member.hasPerks}`}</Box> : null}</>}
        primaryTypographyProps={{ variant: 'body2', fontWeight: 500, noWrap: true }}
        secondaryTypographyProps={{ variant: 'caption', component: 'div', sx: { color: down ? 'error.main' : 'text.secondary', lineHeight: 1.4, overflowWrap: 'anywhere' } }} />
      {hp != null ? (
        <Box sx={{ width: 88, ml: 2, flexShrink: 0 }}>
          {/* Gezondheid (hp / maxHp): hartje plus tooltip, en een volledige zin voor schermlezers. */}
          <Tooltip title={T.member.hpTitle}>
            <Stack direction="row" alignItems="center" justifyContent="flex-end" spacing={0.5} role="img" aria-label={T.member.hpAria(n(m.hp), n(m.maxHp))}
              sx={{ mb: 0.5, color: down ? 'error.main' : 'text.secondary' }}>
              <HealthIcon sx={{ fontSize: 12 }} aria-hidden="true" />
              <Typography variant="caption" component="span" aria-hidden="true" sx={NUM}>{n(m.hp)} / {n(m.maxHp)}</Typography>
            </Stack>
          </Tooltip>
          <LinearProgress variant="determinate" value={hp} color={down || hurt ? 'error' : 'primary'} aria-hidden="true" />
        </Box>
      ) : null}
    </>
  );
}

// Tot 1400 pixels: een kaart met rijen die de details in een dialoog openen.
export function MembersCard({ rows, onOpen }) {
  return (
    <SectionCard title={T.member.heading} subheader={membersSub(rows)} noPad titleId="card-members">
      <List disablePadding sx={{ display: 'grid', gridTemplateColumns: { xs: 'minmax(0, 1fr)', lg: 'repeat(2, minmax(0, 1fr))' }, '& > :not(.MuiListItemButton-root)': { gridColumn: '1 / -1' } }}>
        <ShowAll items={rows} first={12} label={T.member.heading}>
          {(r) => (
            <ListItemButton key={r.key} onClick={() => onOpen(r.m)} aria-label={T.member.open(txt(r.m.name))}
              sx={{ px: 2, py: 1, borderTop: 1, borderColor: 'divider', borderRadius: 0, '&:last-of-type': { borderRadius: 0 } }}>
              <MemberBits r={r} />
            </ListItemButton>
          )}
        </ShowAll>
      </List>
    </SectionCard>
  );
}

// Breed scherm: de lijst links, de details van het gekozen lid rechts in beeld. Eén tabstop voor de lijst; pijltjes,
// Home en End kiezen een ander lid.
export function MembersPane({ snap, rows }) {
  const listRef = useRef(null);
  const [picked, setPicked] = useState(rows[0].key); // op sleutel: na een verversing blijft de keuze staan
  const at = Math.max(0, rows.findIndex((r) => r.key === picked));
  const { m } = rows[at];
  const onKeyDown = (e) => {
    const to = { ArrowDown: at + 1, ArrowUp: at - 1, Home: 0, End: rows.length - 1 }[e.key];
    if (to === undefined || e.altKey || e.ctrlKey || e.metaKey) return;
    e.preventDefault();
    const i = Math.max(0, Math.min(rows.length - 1, to));
    setPicked(rows[i].key);
    listRef.current.children[i].focus();
  };
  return (
    <Box sx={{ display: 'grid', gap: 2, alignItems: 'start', gridTemplateColumns: 'minmax(0, 2fr) minmax(0, 3fr)' }}>
      <SectionCard title={T.member.heading} subheader={membersSub(rows)} noPad titleId="card-members">
        <List ref={listRef} disablePadding role="listbox" aria-label={T.member.list} onKeyDown={onKeyDown}>
          {rows.map((r, i) => (
            <ListItemButton key={r.key} component="li" role="option" aria-selected={i === at} selected={i === at} tabIndex={i === at ? 0 : -1} disableRipple
              onClick={() => setPicked(r.key)}
              sx={(t) => ({
                px: 2, py: 0.75, borderTop: i ? 1 : 0, borderColor: 'divider', borderRadius: 0, transition: 'none', '& .MuiListItemText-root': { my: 0 }, scrollMarginTop: 'calc(var(--bars, 0px) + 8px)', scrollMarginBottom: 8,
                // Signaalkleuren zijn alleen op een effen kaart bewaakt, niet op de tint van de gekozen rij.
                '&.Mui-selected .MuiListItemText-secondary, &.Mui-selected .MuiListItemText-secondary *, &.Mui-selected .MuiStack-root': { color: 'text.primary' },
                '&.Mui-focusVisible': { outline: `2px solid ${t.palette.primary.main}`, outlineOffset: -3 },
              })}>
              <MemberBits r={r} />
            </ListItemButton>
          ))}
        </List>
      </SectionCard>
      {/* Blijft staan terwijl je door de lijst scrolt; is hij hoger dan het scherm, dan scrolt hij zelf. */}
      <Box sx={{ position: 'sticky', top: 'calc(var(--bars, 0px) + 16px)', '@media (max-height: 640px)': { position: 'static' } }}>
        <SectionCard title={txt(m.name)} subheader={memberRole(m)} titleId="member-detail"
          sx={{ maxHeight: 'calc(100vh - var(--bars, 0px) - 32px)', overflowY: 'auto', '@media (max-height: 640px)': { maxHeight: 'none' } }}>
          <Box sx={{ display: 'grid', gap: 2 }}><MemberDetail m={m} snap={snap} columns /></Box>
        </SectionCard>
      </Box>
    </Box>
  );
}

export function MemberDialog({ open, m, snap, onClose }) {
  if (!m) return <DetailDialog open={false} onClose={onClose} title="" />;
  return <DetailDialog open={open} onClose={onClose} title={txt(m.name)} sub={memberRole(m)}><MemberDetail m={m} snap={snap} /></DetailDialog>;
}

// Wat er te verdelen is, met de aantallen. Niets bij een oude mod of een kind.
function Unspent({ m, role }) {
  const u = unspentOf(m);
  if (!u) return null;
  const bits = [u.focus ? T.member.focusN(u.focus, n(u.focus)) : null, u.attributes ? T.member.attributesN(u.attributes, n(u.attributes)) : null, u.perks ? T.member.perksN(u.perks, n(u.perks)) : null].filter(Boolean);
  return (
    <Row label={T.member.unspent} last={!role}>
      <Stack direction="row" alignItems="center" justifyContent="flex-end" spacing={0.5}>
        <Typography variant="body2" sx={{ ...NUM, fontWeight: 500, overflowWrap: 'anywhere', color: u.any ? 'text.primary' : 'text.secondary' }}>{bits.length ? bits.join(', ') : T.member.nothingUnspent}</Typography>
        {u.any && m.state !== 'Dead' ? <AddToPlan plan={{ text: T.plans.todo.points(txt(m.name)), detail: u.focus && role && role.room ? T.member.focusFor(role.skill) : null }} sx={{ my: -0.75 }} /> : null}
      </Stack>
    </Row>
  );
}

// De rol waar dit lid het dichtst bij zit, wat hij achterloopt en of er nog focus bij kan. Wie de beste is per rol staat op Clan > Roles.
function Closest({ m, role }) {
  if (!role) return null;
  const M = T.member;
  const u = unspentOf(m);
  const fit = u && u.focus && role.room ? Math.min(u.focus, role.room) : 0;
  const facts = [
    M.closestSkill(role.skill, n(role.value)),
    role.best === null ? M.bestOf : role.behind ? M.behind(n(role.behind), role.best) : M.levelWith(role.best),
    role.focus === null ? null : M.focusOf(n(role.focus), n(FOCUS_MAX)),
  ].filter(Boolean).join(', ');
  return <Row label={M.closest} value={T.companions.role[role.key]} note={[`${facts}.`, fit ? M.room(fit, n(fit), role.skill) : null].filter(Boolean).join(' ')} last />;
}

// columns: de skills in twee kolommen, voor het paneel op een breed scherm.
function MemberDetail({ m, snap, columns }) {
  const { visitor } = useApp();
  const role = visitor ? null : closestRoles(snap).get(m) || null;
  let skills = arr(m.skills);
  const heroSkills = yes(m.isMain) ? arr(obj(snap.hero).skills) : [];
  if (heroSkills.length > skills.length) skills = heroSkills;
  skills = skills.filter((s) => isNum(s.value)).slice().sort((a, b) => b.value - a.value);
  const hasFocus = Array.isArray(m.focus);
  const focus = new Map();
  arr(m.focus).forEach((f) => { if (typeof f.name === 'string' && isNum(f.value)) focus.set(f.name, f.value); });
  const top = Math.max(300, skills.length ? skills[0].value : 0);
  const status = yes(m.prisoner) ? T.member.prisoner : txt(m.settlement, txt(m.party, T.member.travelling));
  return (
    <>
      <Box sx={columns ? { columnCount: 2, columnGap: 4, '& > div > *': { breakInside: 'avoid' } } : undefined}><KV rows={[
        [T.member.level, n(m.level)],
        isNum(m.age) ? [T.member.age, n(m.age)] : null,
        isNum(m.hp) ? [T.member.health, n(m.hp) + (isNum(m.maxHp) ? ' / ' + n(m.maxHp) : ''), isNum(m.maxHp) && m.hp < m.maxHp * 0.5 ? 'warn' : null] : null,
        [T.member.where, status, yes(m.prisoner) ? 'down' : null],
      ]} /></Box>
      <Box><Unspent m={m} role={role} /><Closest m={m} role={role} /></Box>
      <Box>
        <Typography variant="overline" color="text.secondary" component="h3" sx={{ display: 'block' }}>
          {T.member.skills}{hasFocus ? ' · ' + T.member.withFocus : ''}
        </Typography>
        {skills.length ? (
          <Box sx={columns ? { columnCount: 2, columnGap: 4 } : undefined}>
            {skills.map((s, i) => {
              const name = txt(s.name);
              return (
                <Stack key={i} direction="row" alignItems="center" spacing={1.5} sx={{ py: columns ? 0.75 : 1, borderTop: i || columns ? 1 : 0, borderColor: 'divider', breakInside: 'avoid' }}>
                  <Typography variant="body2" sx={{ width: { xs: 96, sm: columns ? 96 : 128 }, flexShrink: 0, overflowWrap: 'anywhere' }}>{name}</Typography>
                  <LinearProgress variant="determinate" value={pct((s.value / top) * 100)} sx={{ flex: 1 }} aria-label={name} />
                  <Typography variant="body2" sx={{ ...NUM, width: 36, textAlign: 'right', fontWeight: 500 }}>{n(s.value)}</Typography>
                  {hasFocus ? <FocusBlocks value={focus.get(name) || 0} /> : null}
                </Stack>
              );
            })}
          </Box>
        ) : <Empty />}
        {hasFocus ? null : <Typography variant="caption" color="text.secondary" component="p" sx={{ mt: 1 }}>{T.member.focusNoData}</Typography>}
      </Box>
    </>
  );
}
