/**
 * Out of Time calendar date/status helpers (C1a — r953, C2a — r954, C3a — r955, C4a — r957, C5a — r958, C6a — r959, C7a — r960, C8a — r961, C9a — r962, C10a — r963, C11a — r964, C12a — r965).
 * Loaded after flyer helpers and before the main inline script.
 * Preserves legacy _cal* / _isPastGig / _blackout* / getHoliday* / birthday / important-date / Next Up global names for Calendar compatibility.
 * _calColor defers gig/rehearsal/blackout colors to inline _eventColor(EC).
 * Blackout confirm UI / conflict discovery remain inline.
 * Holiday helpers are exact-date only (no weekend-observed substitution).
 * Birthday helpers match MM-DD only; getMembersBornOn accepts an explicit members list (no owned members array).
 * getImportantDatesOn accepts an explicit Important Date list (legacy one-arg alias uses window.importantDates).
 * Next Up formatters: _calNextUpLine accepts an explicit gigDetails map (legacy one-arg alias uses window.gigDetails).
 * _calCustomEntryRows materializes one Important Date with explicit year/color inputs.
 * _customEntriesAsRows collects Important Date rows with explicit list/year/color inputs (legacy zero-arg alias uses window globals).
 * _calRowsInMonth filters display rows for a month with explicit rows/year/month inputs (legacy zero-arg alias uses window._calDisplayRows / CY / CM).
 * _calUpcomingRows builds upcoming rows with explicit displayRows / nowDate / daysAhead / membersList (legacy one-arg alias uses window._calDisplayRows / new Date() / window.members).
 * _calDisplayRows composes events + custom rows with explicit eventsList / customRows (legacy zero-arg alias uses window.events / window._customEntriesAsRows()).
 * Inline function _pad remains in index.html for Important Date modal use.
 */
function _calTypeIcon(type){
  // Private bands: each type's one icon (js/oot-event-types.js), as in Agenda, the filter, day details, + Event and
  // the key, sized by the marker's font-size; r968 keeps its guitar and drum.
  var band = typeof window !== 'undefined' && typeof window._ootIsBandMode === 'function' && window._ootIsBandMode();
  if(band && window.OOT_EVT && window.OOT_EVT.get(type)) return window.OOT_EVT.icon(type, '1em');
  if(type === 'gig') return '&#127928;';
  if(type === 'rehearsal') return '&#129345;';
  if(type === 'blackout') return '&#128683;';
  if(type === 'custom') return '&#9733;';
  if(type === 'birthday') return '<span class="icon-cake" aria-hidden="true" style="width:1.1em;height:1.1em;vertical-align:-.25em;"></span>';
  if(type === 'holiday') return '<span class="icon-usflag" aria-hidden="true" style="width:1.1em;height:1.1em;vertical-align:-.25em;"></span>';
  return '&#8226;';
}

function _calSafe(s){
  return String(s || '').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
}

function _calColor(type, row){
  if(type === 'custom') return (row && row._customColor) || '#06d6a0';
  if(type === 'birthday') return '#f5c518';
  if(type === 'holiday') return '#4a9eff';
  try {
    if(typeof window !== 'undefined' && typeof window._eventColor === 'function'){
      return window._eventColor(type);
    }
  } catch(e){}
  if(typeof _eventColor === 'function') return _eventColor(type);
  return '#06d6a0';
}

function _calCompactDateLabel(dateStr){
  var parts = String(dateStr||'').split('-');
  if(parts.length !== 3) return String(dateStr||'');
  var dt = new Date(Number(parts[0]), Number(parts[1])-1, Number(parts[2]));
  try { return dt.toLocaleDateString([], {weekday:'short', day:'numeric'}); }
  catch(e){ return String(dateStr||''); }
}

function _calTodayDate(){ return new Date(); }

function _calTodayKey(d){
  d = d || _calTodayDate();
  return d.getFullYear() + '-' + String(d.getMonth()+1).padStart(2,'0') + '-' + String(d.getDate()).padStart(2,'0');
}

// True if the gig date has already passed (debrief makes sense).
function _isPastGig(ev){
  if(!ev || !ev.date) return false;
  // Compare YYYY-MM-DD strings — robust against timezones.
  // Strictly before today; same-day = not yet.
  return ev.date < _calTodayKey();
}

function _blackoutNameFromTitle(title){
  var t = String(title || 'Unavailable').trim();
  return t.replace(/\s+unavailable\s*$/i,'').trim() || t || 'Unavailable';
}

function _blackoutConflictLine(conflicts){
  var names = conflicts.map(function(c){ return c.person; }).filter(Boolean);
  var unique = [];
  var seen = {};
  names.forEach(function(n){ if(!seen[n]){ seen[n]=true; unique.push(n); } });
  var shown = unique.slice(0,6).join(', ');
  if(unique.length > 6) shown += ' +' + (unique.length - 6) + ' more';
  return unique.length === 1 ? (shown + ' is unavailable') : (shown + ' are unavailable');
}

function _blackoutConflictMessage(kind, dateStr, conflicts, mode){
  var noun = String(kind || 'event');
  var action = mode === 'open'
    ? 'This is a scheduling conflict. Choose a different date unless you intentionally want to continue anyway.'
    : 'This is a scheduling conflict. Choose a different date unless you intentionally want to save anyway.';
  // BUSY-MARK (preview, js/oot-busy-mark.js): "Sam (bass) is busy 2–5 PM that day. Book anyway, or line up a sub."
  var BM = typeof window !== 'undefined' && window.OOT_BUSY_MARK && window.OOT_BUSY_MARK.on() ? window.OOT_BUSY_MARK : null;
  if(BM && (conflicts || []).some(function(c){ return c && c.busy; })){
    var hard = (conflicts || []).filter(function(c){ return c && !c.busy; });
    var soft = BM.conflictText(kind, conflicts);
    return hard.length ? 'Blackout conflict found for ' + dateStr + '.\n\n' + _blackoutConflictLine(hard) + '.\n' + soft.split('\n\n')[0] + '\n\n' + action : soft;
  }
  // Shared availability ("busy") says when — never what (a personal entry's details stay with its owner).
  var busy = (conflicts || []).filter(function(c){ return c && c.title === 'Busy' && c.note; }).map(function(c){ return c.person + ': ' + c.note; });
  return 'Blackout conflict found for ' + dateStr + '.\n\n' + _blackoutConflictLine(conflicts) + '.' + (busy.length ? '\n' + busy.join('\n') : '') + '\n\n' + action;
}

// US Federal Holidays (C4a — r957). Module-private pad/fmt; do not export window._pad.
function _holidayPad(n){ return n<10 ? '0'+n : ''+n; }
function _holidayFmt(year, month0, day){ return year + '-' + _holidayPad(month0+1) + '-' + _holidayPad(day); }

function _nthDayOfMonth(year, month0, dayOfWeek, n){
  // n-th occurrence of dayOfWeek (0=Sun..6=Sat) in month0 (0..11) of year
  var first = new Date(year, month0, 1);
  var offset = (dayOfWeek - first.getDay() + 7) % 7;
  return 1 + offset + (n-1)*7;
}
function _lastDayOfMonth(year, month0, dayOfWeek){
  var lastDate = new Date(year, month0+1, 0);
  var diff = (lastDate.getDay() - dayOfWeek + 7) % 7;
  return lastDate.getDate() - diff;
}

function getUSFederalHolidays(year){
  // Returns array of {date:'YYYY-MM-DD', name:'...'}
  return [
    {date: _holidayFmt(year, 0, 1),  name: "New Year's Day"},
    {date: _holidayFmt(year, 0, _nthDayOfMonth(year, 0, 1, 3)),  name: 'Martin Luther King Jr. Day'},
    {date: _holidayFmt(year, 1, _nthDayOfMonth(year, 1, 1, 3)),  name: "Presidents' Day"},
    {date: _holidayFmt(year, 4, _lastDayOfMonth(year, 4, 1)),    name: 'Memorial Day'},
    {date: _holidayFmt(year, 5, 19), name: 'Juneteenth'},
    {date: _holidayFmt(year, 6, 4),  name: 'Independence Day'},
    {date: _holidayFmt(year, 8, _nthDayOfMonth(year, 8, 1, 1)),  name: 'Labor Day'},
    {date: _holidayFmt(year, 9, _nthDayOfMonth(year, 9, 1, 2)),  name: 'Columbus Day'},
    {date: _holidayFmt(year, 10, 11),name: 'Veterans Day'},
    {date: _holidayFmt(year, 10, _nthDayOfMonth(year, 10, 4, 4)),name: 'Thanksgiving'},
    {date: _holidayFmt(year, 11, 25),name: 'Christmas Day'}
  ];
}
function getHolidayOn(ds){
  if(!ds) return null;
  var y = parseInt(ds.split('-')[0], 10);
  if(isNaN(y)) return null;
  var list = getUSFederalHolidays(y);
  for(var i=0;i<list.length;i++){
    if(list[i].date === ds) return list[i];
  }
  return null;
}

// Birthday MM-DD helpers (C5a — r958). getMembersBornOn takes membersList explicitly.
/** A birthday's [year, month, day] parts. Mates saves "MM-DD" (BDAY-MMDD, Dec 12: no birthday ever showed for a band
 *  member); older records are "YYYY-MM-DD"; "M/D" is accepted too. Anything else gives null. */
function _ootBdayParts(bday){
  if(!bday) return null;
  var p = String(bday).trim().replace(/\//g, '-').split('-');
  if(p.length === 2) p = ['', p[0], p[1]];
  if(p.length < 3) return null;
  var m = parseInt(p[1],10), d = parseInt(p[2],10);
  if(!(m >= 1 && m <= 12 && d >= 1 && d <= 31)) return null;
  return [p[0], m, d];
}
function isBirthdayToday(bday){
  // Compare month and day only, so the year doesn't matter.
  var b = _ootBdayParts(bday);
  if(!b) return false;
  var t = new Date();
  return b[1]===t.getMonth()+1 && b[2]===t.getDate();
}
function isBirthdayOnDate(bday, ds){
  if(!bday || !ds) return false;
  var b = _ootBdayParts(bday);
  var d = String(ds).split('-');
  if(!b || d.length<3) return false;
  return b[1]===parseInt(d[1],10) && b[2]===parseInt(d[2],10);
}
function getMembersBornOn(dateString, membersList){
  var list = membersList || [];
  return list.filter(function(m){ return isBirthdayOnDate(m.bday, dateString); });
}

// Important Date day filter (C6a — r959). getImportantDatesOn takes importantDatesList explicitly.
function getImportantDatesOn(ds, importantDatesList){
  if(!ds) return [];
  var d = ds.split('-');
  if(d.length<3) return [];
  var mm = d[1], dd = d[2];
  var list = importantDatesList || [];
  return list.filter(function(x){
    if(!x.date) return false;
    if(x.recurring){
      // Stored as 'MM-DD' (recurring annually) or 'YYYY-MM-DD' (we still match MM-DD)
      var p = String(x.date).split('-');
      var xMM = p.length===2 ? p[0] : p[1];
      var xDD = p.length===2 ? p[1] : p[2];
      return xMM===mm && xDD===dd;
    } else {
      return x.date === ds;
    }
  });
}

// Next Up display formatters (C7a — r960). _calNextUpLine takes gigDetailsMap explicitly.
function _calNextUpCalendarIcon(){
  return '<span class="cal-next-up-icon" aria-hidden="true"><img src="Calendaricon.png?v=r250" class="cal-next-up-img" alt=""></span>';
}

function _calNextUpLine(row, gigDetailsMap){
  if(!row) return 'No upcoming calendar items';
  var bits = [_calCompactDateLabel(row.date)];
  if(row.title) bits.push(_calSafe(row.title));
  var details = gigDetailsMap || {};
  var det = (row.type === 'gig' && row.id && details[row.id]) ? details[row.id] : null;
  var time = (det && det.settime) || row.settime || row.time || '';
  if(time) bits.push(_calSafe(String(time).toUpperCase()));
  return bits.join('<span class="next-up-dot">•</span>');
}

// Important Date single-entry row materializer (C8a — r961).
// The caller owns list collection, current-year lookup, and default-color selection.
function _calCustomEntryRows(entry, currentYear, defaultColor){
  if(!entry || !entry.date) return [];
  var rows = [];
  if(entry.recurring){
    var p = String(entry.date).split('-');
    var mm, dd;
    if(p.length === 2){ mm = p[0]; dd = p[1]; }
    else if(p.length === 3){ mm = p[1]; dd = p[2]; }
    else return rows;
    [currentYear, currentYear+1].forEach(function(yr){
      rows.push({
        id: 'idate-' + entry.id + '-' + yr,
        date: yr + '-' + mm + '-' + dd,
        type: 'custom',
        title: entry.title || 'Untitled',
        note: entry.note || entry.notes || '',
        startTime: entry.startTime || '',
        endTime: entry.endTime || '',
        allDay: !!entry.allDay,
        _customColor: defaultColor,
        _customSourceId: entry.id,
        _customRecurring: true
      });
    });
  } else {
    rows.push({
      id: 'idate-' + entry.id,
      date: entry.date,
      type: 'custom',
      title: entry.title || 'Untitled',
      note: entry.note || entry.notes || '',
      startTime: entry.startTime || '',
      endTime: entry.endTime || '',
      allDay: !!entry.allDay,
      _customColor: defaultColor,
      _customSourceId: entry.id,
      _customRecurring: false
    });
  }
  return rows;
}

// Important Date collector (C9a — r962). Accepts list/year/color explicitly; single-entry transform via _calCustomEntryRows.
function _customEntriesAsRows(importantDatesList, currentYear, defaultColor){
  var list = importantDatesList || [];
  var out = [];
  list.forEach(function(x){
    out = out.concat(_calCustomEntryRows(x, currentYear, defaultColor));
  });
  return out;
}

// Month row filter (C10a — r963). Accepts display rows + year/month0 explicitly.
function _calRowsInMonth(displayRows, year, month0){
  var rows = displayRows || [];
  function fmt(y, m, d){
    return y + '-' + String(m + 1).padStart(2, '0') + '-' + String(d).padStart(2, '0');
  }
  var start = fmt(year, month0, 1);
  var end = fmt(year, month0, new Date(year, month0 + 1, 0).getDate());
  return rows.filter(function(e){ return e.date >= start && e.date <= end; });
}

// Upcoming rows collector (C11a — r964). Accepts display rows + now + daysAhead + members explicitly.
function _calUpcomingRows(displayRows, nowDate, daysAhead, membersList){
  daysAhead = daysAhead || 14;
  var today = nowDate || new Date();
  var start = new Date(today.getFullYear(), today.getMonth(), today.getDate());
  var end = new Date(start.getTime() + daysAhead * 86400000);
  function ds(dt){
    return dt.getFullYear() + '-' + String(dt.getMonth() + 1).padStart(2, '0') + '-' + String(dt.getDate()).padStart(2, '0');
  }
  var rows = displayRows || [];
  var out = rows.filter(function(e){ return e.date >= ds(start) && e.date <= ds(end); });
  var members = membersList || [];

  for(var t = new Date(start.getTime()); t <= end; t = new Date(t.getTime() + 86400000)){
    var dateStr = ds(t);
    var bdays = getMembersBornOn(dateStr, members);
    bdays.forEach(function(mm){
      out.push({date: dateStr, type: 'birthday', title: mm.name.split(' ')[0] + "'s Birthday", note: 'Band birthday'});
    });
    var h = getHolidayOn(dateStr);
    if(h){ out.push({date: dateStr, type: 'holiday', title: h.name, note: 'US Holiday'}); }
  }

  out.sort(function(a, b){ return a.date.localeCompare(b.date); });
  return out;
}

// Display-row composer (C12a — r965). Accepts events list + custom rows explicitly.
function _calDisplayRows(eventsList, customRows){
  var events = eventsList || [];
  var custom = customRows || [];
  return events.slice().concat(custom);
}

window.OOT_CALENDAR_HELPERS = {
  typeIcon: _calTypeIcon,
  safe: _calSafe,
  color: _calColor,
  compactDateLabel: _calCompactDateLabel,
  todayDate: _calTodayDate,
  todayKey: _calTodayKey,
  isPastGig: _isPastGig,
  blackoutNameFromTitle: _blackoutNameFromTitle,
  blackoutConflictLine: _blackoutConflictLine,
  blackoutConflictMessage: _blackoutConflictMessage,
  usFederalHolidays: getUSFederalHolidays,
  getUSFederalHolidays: getUSFederalHolidays,
  holidayOn: getHolidayOn,
  getHolidayOn: getHolidayOn,
  bdayParts: _ootBdayParts,
  birthdayToday: isBirthdayToday,
  isBirthdayToday: isBirthdayToday,
  birthdayOnDate: isBirthdayOnDate,
  isBirthdayOnDate: isBirthdayOnDate,
  membersBornOn: getMembersBornOn,
  getMembersBornOn: getMembersBornOn,
  importantDatesOn: getImportantDatesOn,
  getImportantDatesOn: getImportantDatesOn,
  nextUpCalendarIcon: _calNextUpCalendarIcon,
  nextUpLine: _calNextUpLine,
  customEntryRows: _calCustomEntryRows,
  customEntriesAsRows: _customEntriesAsRows,
  rowsInMonth: _calRowsInMonth,
  upcomingRows: _calUpcomingRows,
  displayRows: _calDisplayRows
};

window._calTypeIcon = window.OOT_CALENDAR_HELPERS.typeIcon;
window._calSafe = window.OOT_CALENDAR_HELPERS.safe;
window._calColor = window.OOT_CALENDAR_HELPERS.color;
window._calCompactDateLabel = window.OOT_CALENDAR_HELPERS.compactDateLabel;
window._calTodayDate = window.OOT_CALENDAR_HELPERS.todayDate;
window._calTodayKey = window.OOT_CALENDAR_HELPERS.todayKey;
window._isPastGig = window.OOT_CALENDAR_HELPERS.isPastGig;
window._blackoutNameFromTitle = window.OOT_CALENDAR_HELPERS.blackoutNameFromTitle;
window._blackoutConflictLine = window.OOT_CALENDAR_HELPERS.blackoutConflictLine;
window._blackoutConflictMessage = window.OOT_CALENDAR_HELPERS.blackoutConflictMessage;
window.getUSFederalHolidays = window.OOT_CALENDAR_HELPERS.usFederalHolidays;
window.getHolidayOn = window.OOT_CALENDAR_HELPERS.holidayOn;
window.isBirthdayToday = window.OOT_CALENDAR_HELPERS.isBirthdayToday;
window.isBirthdayOnDate = window.OOT_CALENDAR_HELPERS.isBirthdayOnDate;
window.getMembersBornOn = function(ds){
  return window.OOT_CALENDAR_HELPERS.getMembersBornOn(ds, window.members);
};
window.getImportantDatesOn = function(ds){
  return window.OOT_CALENDAR_HELPERS.getImportantDatesOn(ds, window.importantDates);
};
window._calNextUpCalendarIcon = window.OOT_CALENDAR_HELPERS.nextUpCalendarIcon;
window._calNextUpLine = function(row){
  return window.OOT_CALENDAR_HELPERS.nextUpLine(row, window.gigDetails);
};
window._calCustomEntryRows = window.OOT_CALENDAR_HELPERS.customEntryRows;
window._customEntriesAsRows = function(){
  return window.OOT_CALENDAR_HELPERS.customEntriesAsRows(
    window.importantDates,
    new Date().getFullYear(),
    window.IDATE_DEFAULT_COLOR
  );
};
window._calDisplayRows = function(){
  return window.OOT_CALENDAR_HELPERS.displayRows(
    window.events,
    window._customEntriesAsRows()
  );
};
window._calRowsInMonth = function(){
  var rows = (typeof window._calDisplayRows === 'function') ? window._calDisplayRows() : [];
  return window.OOT_CALENDAR_HELPERS.rowsInMonth(rows, window.CY, window.CM);
};
window._calUpcomingRows = function(daysAhead){
  var rows = (typeof window._calDisplayRows === 'function') ? window._calDisplayRows() : [];
  return window.OOT_CALENDAR_HELPERS.upcomingRows(rows, new Date(), daysAhead, window.members);
};
