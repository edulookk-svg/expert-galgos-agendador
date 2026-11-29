export function positive(value) {
  const number = Number(value);
  return Number.isFinite(number) && number > 0 ? number : null;
}

export function trialStatus(run) {
  if (!run) return null;
  const flag = String(run.trial_flag ?? '').trim().toUpperCase();
  const trial = /^(?:T\d*|TRIAL)$/i;
  if (run.is_trial === true || trial.test(flag) || trial.test(String(run.grade ?? '').trim())) return true;
  return run.is_trial === false || flag === 'NT' ? false : null;
}

export function sameCourse(race, run) {
  const distance = positive(race.distance_m);
  return Boolean(run.track_id) && String(run.track_id) === String(race.track_id) &&
    distance !== null && positive(run.distance_m) === distance;
}

export function isHandicapRace(record) {
  const grade = String(record?.grade ?? '').trim().toUpperCase();
  if (/^(?:HP|HCP|HANDICAP)$/.test(grade)) return true;
  // A trial or an ungraded line can identify its handicap through either runner's mark.
  return [record?.handicap_source, record?.handicap_m, record?.winner_or_second_handicap].some(value => {
    const mark = String(value ?? '').trim();
    return /^\(?\s*(?:SCR|R\s*\d+(?:\.\d+)?\s*M?)\s*\)?$/i.test(mark) || positive(mark) !== null;
  });
}

function sourceMinute(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}[ T](?:[01]\d|2[0-3]):[0-5]\d(?:$|:)/.test(value)) return '';
  return value.slice(0,16).replace('T',' ');
}

export function latestComparableStart(race, history) {
  const target = sourceMinute(race.scheduled_source);
  if (!target || !Array.isArray(history)) return null;
  const candidates = [];
  for (const run of history) {
    if (!run || !sameCourse(race,run) || isHandicapRace(run)) continue;
    const previous = sourceMinute(run.datetime_source);
    if (!previous || previous >= target ||
        (previous.slice(0,10) === target.slice(0,10) && previous.endsWith(' 00:00'))) continue;
    candidates.push(previous === run.datetime_source ? run : {...run,datetime_source:previous});
  }
  return recentStarts({...race,scheduled_source:target},candidates)[0] ?? null;
}

export function lastComparableRace(race, history) {
  const run = latestComparableStart(race,history);
  const time = positive(run?.calculated_time_s);
  return time === null ? null : {time,date:run.datetime_source.slice(0,10),isTrial:trialStatus(run) === true};
}

export function recentStarts(race, history) {
  const used = new Set();
  const starts = [];
  const ordered = [...history].sort((a, b) =>
    String(b.datetime_source ?? '').localeCompare(String(a.datetime_source ?? '')));
  for (const run of ordered) {
    if (run.race_id != null && String(run.race_id) === String(race.id)) continue;
    if (run.datetime_source && race.scheduled_source && run.datetime_source >= race.scheduled_source) continue;
    const result = String(run.position_text ?? '').trim();
    if (Number(run.position) === 18 || /^(?:n\.?\s*r\.?|non[- ]?runner|wd|w\/d|withdrawn|dns|reserve|void|no race)$/i.test(result)) continue;
    const hasOutcome = Boolean(result || positive(run.position) || positive(run.calculated_time_s) || positive(run.sectional_s));
    if (!hasOutcome && trialStatus(run) !== true) continue;
    // The source sometimes repeats the same performance in two form rows.
    const key = run.race_id != null ? String(run.race_id) : (run.datetime_source && run.track_id && run.datetime_source + '/' + run.track_id);
    if (key && used.has(key)) continue;
    if (key) used.add(key);
    starts.push(run);
  }
  return starts;
}
