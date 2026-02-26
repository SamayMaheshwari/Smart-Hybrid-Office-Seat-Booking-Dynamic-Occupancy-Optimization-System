import './style.css'

type BatchId = 1 | 2
type SquadId = 1 | 2 | 3 | 4 | 5

type BookingType = 'DESIGNATED' | 'FLOATER'
type BookingStatus = 'ACTIVE' | 'RELEASED'
type PageId = 'dashboard' | 'dayView' | 'employeeInsights' | 'analytics'
type ThemeId = 'dark' | 'light'

interface Employee {
  id: string
  name: string
  batch: BatchId
  squad: SquadId
}

interface Booking {
  id: string
  employeeId: string
  date: string // yyyy-mm-dd
  type: BookingType
  status: BookingStatus
  createdAt: string
  releasedAt?: string
}

interface DayStats {
  dateStr: string
  designatedActive: number
  floaterActive: number
  designatedReleasedBefore11: number
  floaterAvailable: number
  totalActive: number
}

const TOTAL_SEATS = 50
const DESIGNATED_CAPACITY = 40
const BASE_FLOATER = 10

// Reference date for start of Week 1 in the 2-week cycle (Monday)
// Adjust as needed; this is mainly for demo purposes.
const CYCLE_START = new Date('2026-01-05T00:00:00') // Monday of Week 1

const MS_PER_DAY = 24 * 60 * 60 * 1000

function stripTime(date: Date): Date {
  const d = new Date(date)
  d.setHours(0, 0, 0, 0)
  return d
}

function toDateOnlyString(date: Date): string {
  const d = stripTime(date)
  const year = d.getFullYear()
  const month = String(d.getMonth() + 1).padStart(2, '0')
  const day = String(d.getDate()).padStart(2, '0')
  return `${year}-${month}-${day}`
}

function parseDateOnly(dateStr: string): Date {
  const [y, m, d] = dateStr.split('-').map((v) => Number(v))
  return new Date(y, m - 1, d)
}

function addDays(date: Date, days: number): Date {
  return new Date(stripTime(date).getTime() + days * MS_PER_DAY)
}

function isSameDay(a: Date, b: Date): boolean {
  return stripTime(a).getTime() === stripTime(b).getTime()
}

function isWorkingDay(date: Date): boolean {
  const day = stripTime(date).getDay()
  // 1 = Monday, 5 = Friday
  return day >= 1 && day <= 5
}

function getNextWorkingDay(date: Date): Date {
  let d = addDays(date, 1)
  while (!isWorkingDay(d)) {
    d = addDays(d, 1)
  }
  return d
}

function getWeekCycleIndex(date: Date): 1 | 2 {
  const start = stripTime(CYCLE_START)
  const target = stripTime(date)
  const diffDays = Math.floor((target.getTime() - start.getTime()) / MS_PER_DAY)
  const offset = ((diffDays % 14) + 14) % 14 // 0..13
  return offset < 7 ? 1 : 2
}

function isTeamDayForEmployee(employee: Employee, date: Date): boolean {
  if (!isWorkingDay(date)) return false
  const dayOfWeek = stripTime(date).getDay() // 0=Sun,1=Mon,...6=Sat
  const weekCycle = getWeekCycleIndex(date)

  if (employee.batch === 1) {
    if (weekCycle === 1) {
      // Week 1 → Mon, Tue, Wed
      return dayOfWeek >= 1 && dayOfWeek <= 3
    }
    // Week 2 → Thu, Fri
    return dayOfWeek === 4 || dayOfWeek === 5
  } else {
    if (weekCycle === 1) {
      // Week 1 → Thu, Fri
      return dayOfWeek === 4 || dayOfWeek === 5
    }
    // Week 2 → Mon, Tue, Wed
    return dayOfWeek >= 1 && dayOfWeek <= 3
  }
}

function getWeekLabel(date: Date): string {
  const weekCycle = getWeekCycleIndex(date)
  return weekCycle === 1 ? 'Week 1 (Cycle)' : 'Week 2 (Cycle)'
}

function getTimeParts(date: Date): { hours: number; minutes: number } {
  return { hours: date.getHours(), minutes: date.getMinutes() }
}

function isAfterOrEqualTime(date: Date, hour: number, minute: number): boolean {
  const { hours, minutes } = getTimeParts(date)
  if (hours > hour) return true
  if (hours < hour) return false
  return minutes >= minute
}

function isBeforeOrEqualTime(date: Date, hour: number, minute: number): boolean {
  const { hours, minutes } = getTimeParts(date)
  if (hours < hour) return true
  if (hours > hour) return false
  return minutes <= minute
}

function getDayStatsForDate(bookings: Booking[], date: Date): DayStats {
  const dateStr = toDateOnlyString(date)
  const prevDay = addDays(date, -1)
  const cutoffPrevDay = new Date(prevDay)
  cutoffPrevDay.setHours(23, 0, 0, 0)

  const relevant = bookings.filter((b) => b.date === dateStr)

  let designatedActive = 0
  let floaterActive = 0
  let designatedReleasedBefore11 = 0

  for (const b of relevant) {
    if (b.status === 'ACTIVE') {
      if (b.type === 'DESIGNATED') designatedActive++
      else floaterActive++
    } else if (b.status === 'RELEASED' && b.type === 'DESIGNATED' && b.releasedAt) {
      const releasedAt = new Date(b.releasedAt)
      if (releasedAt.getTime() <= cutoffPrevDay.getTime()) {
        designatedReleasedBefore11++
      }
    }
  }

  const floaterAvailableRaw = BASE_FLOATER + designatedReleasedBefore11 - floaterActive
  const floaterAvailable = Math.max(0, floaterAvailableRaw)
  const totalActive = designatedActive + floaterActive

  return {
    dateStr,
    designatedActive,
    floaterActive,
    designatedReleasedBefore11,
    floaterAvailable,
    totalActive,
  }
}

function hasBookingForEmployeeOnDate(
  bookings: Booking[],
  employeeId: string,
  dateStr: string,
): Booking | undefined {
  return bookings.find((b) => b.employeeId === employeeId && b.date === dateStr && b.status === 'ACTIVE')
}

function canBookDesignated(params: {
  employee: Employee
  selectedDate: Date
  now: Date
  stats: DayStats
  existingBookingForEmployee?: Booking
}): { allowed: boolean; reason: string } {
  const { employee, selectedDate, now, stats, existingBookingForEmployee } = params
  const today = stripTime(now)
  const sel = stripTime(selectedDate)

  if (!isWorkingDay(sel)) {
    return { allowed: false, reason: 'Bookings are only allowed on working days (Mon–Fri).' }
  }

  if (sel.getTime() < today.getTime()) {
    return { allowed: false, reason: 'Cannot book past dates.' }
  }

  const maxFutureDays = 13 // current 2-week cycle window
  if (sel.getTime() > today.getTime() + maxFutureDays * MS_PER_DAY) {
    return {
      allowed: false,
      reason: 'Cannot book beyond the current 2-week cycle window.',
    }
  }

  if (!isTeamDayForEmployee(employee, sel)) {
    return {
      allowed: false,
      reason: 'Selected date is not a designated team day for this employee.',
    }
  }

  if (existingBookingForEmployee) {
    return { allowed: false, reason: 'Employee already has a booking for this date.' }
  }

  if (stats.designatedActive >= DESIGNATED_CAPACITY) {
    return { allowed: false, reason: 'All designated seats (40) are already booked for this date.' }
  }

  if (stats.totalActive >= TOTAL_SEATS) {
    return { allowed: false, reason: 'Total seat capacity (50) reached for this date.' }
  }

  return { allowed: true, reason: 'Designated booking allowed.' }
}

function canBookFloater(params: {
  employee: Employee
  selectedDate: Date
  now: Date
  stats: DayStats
  existingBookingForEmployee?: Booking
}): { allowed: boolean; reason: string } {
  const { employee, selectedDate, now, stats, existingBookingForEmployee } = params
  const today = stripTime(now)
  const sel = stripTime(selectedDate)

  if (!isWorkingDay(sel)) {
    return { allowed: false, reason: 'Floater bookings are only allowed for working days (Mon–Fri).' }
  }

  if (isTeamDayForEmployee(employee, sel)) {
    return {
      allowed: false,
      reason: 'Selected date is a team day; use designated booking instead.',
    }
  }

  const nextWorking = getNextWorkingDay(today)
  if (!isSameDay(nextWorking, sel)) {
    return {
      allowed: false,
      reason: 'Floater booking is only allowed for the next working day.',
    }
  }

  if (!isAfterOrEqualTime(now, 15, 0)) {
    return {
      allowed: false,
      reason: 'Floater booking is allowed only after 3:00 PM (server time).',
    }
  }

  if (existingBookingForEmployee) {
    return { allowed: false, reason: 'Employee already has a booking for this date.' }
  }

  if (stats.floaterAvailable <= 0) {
    return { allowed: false, reason: 'No floater seats available for this date.' }
  }

  if (stats.totalActive >= TOTAL_SEATS) {
    return { allowed: false, reason: 'Total seat capacity (50) reached for this date.' }
  }

  return { allowed: true, reason: 'Floater booking allowed.' }
}

function canReleaseBooking(booking: Booking, now: Date): { allowed: boolean; reason: string } {
  const bookingDate = parseDateOnly(booking.date)
  const prevDay = addDays(bookingDate, -1)
  const today = stripTime(now)

  if (today.getTime() > prevDay.getTime()) {
    return {
      allowed: false,
      reason: 'Release window has closed (cannot release on or after the booking day).',
    }
  }

  if (today.getTime() < prevDay.getTime()) {
    return { allowed: true, reason: 'Release allowed before the previous day of booking.' }
  }

  // today is exactly D-1
  if (!isBeforeOrEqualTime(now, 23, 0)) {
    return {
      allowed: false,
      reason: 'Release allowed only until 11:00 PM on the previous day of booking.',
    }
  }

  return { allowed: true, reason: 'Release allowed until 11:00 PM previous day.' }
}

// Sample data generation: 2 batches, 5 squads each, 8 members each = 80 employees.
const employees: Employee[] = []
for (let batch: BatchId = 1; batch <= 2; batch++) {
  for (let squad: SquadId = 1; squad <= 5; squad++) {
    for (let idx = 1; idx <= 8; idx++) {
      const id = `B${batch}-S${squad}-E${idx}`
      employees.push({
        id,
        name: `Emp ${batch}${squad}${idx.toString().padStart(2, '0')}`,
        batch,
        squad,
      })
    }
  }
}

interface AppState {
  simulatedNow: Date
  selectedEmployeeId: string
  selectedDateStr: string
  bookings: Booking[]
  currentPage: PageId
  dayViewDateStr: string
  theme: ThemeId
  userMenuOpen: boolean
  employeeSearch: string
}

let bookingCounter = 1
let globalClickListenerAttached = false

const initialNow = new Date()
const appState: AppState = {
  simulatedNow: initialNow,
  selectedEmployeeId: employees[0]?.id ?? '',
  selectedDateStr: toDateOnlyString(initialNow),
  bookings: [],
  currentPage: 'dashboard',
  dayViewDateStr: toDateOnlyString(initialNow),
  theme: 'dark',
  userMenuOpen: false,
  employeeSearch: '',
}

function formatDateHuman(date: Date): string {
  return date.toLocaleDateString(undefined, {
    weekday: 'short',
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  })
}

function renderApp() {
  const root = document.querySelector<HTMLDivElement>('#app')
  if (!root) return

  // Apply theme class to body
  const body = document.body
  body.classList.remove('theme-dark', 'theme-light')
  body.classList.add(appState.theme === 'dark' ? 'theme-dark' : 'theme-light')

  const now = appState.simulatedNow
  const selectedDate = parseDateOnly(appState.selectedDateStr)
  const selectedDateStr = appState.selectedDateStr
  const employee = employees.find((e) => e.id === appState.selectedEmployeeId) ?? employees[0]

  const stats = getDayStatsForDate(appState.bookings, selectedDate)
  const dayViewDate = parseDateOnly(appState.dayViewDateStr)
  const dayViewStats = getDayStatsForDate(appState.bookings, dayViewDate)
  const existingBookingForEmployee = hasBookingForEmployeeOnDate(
    appState.bookings,
    employee.id,
    selectedDateStr,
  )

  const designatedCheck = canBookDesignated({
    employee,
    selectedDate,
    now,
    stats,
    existingBookingForEmployee,
  })

  const floaterCheck = canBookFloater({
    employee,
    selectedDate,
    now,
    stats,
    existingBookingForEmployee,
  })

  const activeBookingsForEmployee = appState.bookings
    .filter((b) => b.employeeId === employee.id)
    .sort((a, b) => a.date.localeCompare(b.date) || a.createdAt.localeCompare(b.createdAt))

  const upcoming = activeBookingsForEmployee.filter(
    (b) => stripTime(parseDateOnly(b.date)).getTime() >= stripTime(now).getTime(),
  )
  const history = activeBookingsForEmployee.filter(
    (b) => stripTime(parseDateOnly(b.date)).getTime() < stripTime(now).getTime(),
  )

  const selectedIsTeamDay = isTeamDayForEmployee(employee, selectedDate)
  const weekLabel = getWeekLabel(selectedDate)

  const existingBookingOnSelectedDate = existingBookingForEmployee
  const releaseInfo =
    existingBookingOnSelectedDate && existingBookingOnSelectedDate.status === 'ACTIVE'
      ? canReleaseBooking(existingBookingOnSelectedDate, now)
      : undefined

  root.innerHTML = `
    <div class="app-shell">
      <header class="app-header">
        <div class="app-header-left">
          <div class="app-header-title-row">
            <div>
              <h1 class="app-title">Smart Hybrid Office Seat Booking</h1>
            </div>
          </div>
          <nav class="nav-tabs" aria-label="Main views">
            <button
              class="nav-tab ${appState.currentPage === 'dashboard' ? 'nav-tab-active' : ''}"
              data-page="dashboard"
            >
              Overview
            </button>
            <button
              class="nav-tab ${appState.currentPage === 'dayView' ? 'nav-tab-active' : ''}"
              data-page="dayView"
            >
              Day occupancy
            </button>
            <button
              class="nav-tab ${appState.currentPage === 'employeeInsights' ? 'nav-tab-active' : ''}"
              data-page="employeeInsights"
            >
              Employee insights
            </button>
            <button
              class="nav-tab ${appState.currentPage === 'analytics' ? 'nav-tab-active' : ''}"
              data-page="analytics"
            >
              Org analytics
            </button>
          </nav>
        </div>
        <div class="now-panel">
          <div class="now-header-row">
            <label class="field-label">Simulated current time</label>
            <button
              id="btn-toggle-theme"
              class="btn btn-ghost btn-icon theme-toggle-btn"
              title="${appState.theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'}"
            >
              ${appState.theme === 'dark' ? '☾' : '☀'}
            </button>
          </div>
          <div class="now-input-row">
            <input
              id="simulated-now-input"
              type="datetime-local"
              class="input"
              value="${toDateTimeLocalValue(now)}"
            />
            <button id="btn-use-system-time" class="btn btn-ghost">Use system time</button>
          </div>
          <div class="now-meta">
            <span>${formatDateHuman(now)}</span>
          </div>
          <button
            id="user-menu-trigger"
            class="user-chip"
            type="button"
            aria-haspopup="menu"
            aria-expanded="${appState.userMenuOpen ? 'true' : 'false'}"
            title="${employee.name} (${employee.id})"
          >
            <div class="user-left">
              <div class="user-avatar">
                ${employee.name
                  .split(' ')
                  .map((part) => part[0])
                  .join('')
                  .slice(0, 2)
                  .toUpperCase()}
              </div>
              <div class="user-info">
                <div class="user-name">${employee.name}</div>
                <div class="user-code">${employee.id}</div>
              </div>
            </div>
            <div class="user-caret" aria-hidden="true">▾</div>
          </button>
          ${
            appState.userMenuOpen
              ? `
            <div id="user-menu" class="user-menu" role="menu">
              <div class="user-menu-header">
                <div class="user-menu-title">Switch employee</div>
                <div class="user-menu-subtitle">Search and select from 80 employees</div>
              </div>
              <div class="user-menu-search">
                <input
                  id="employee-search"
                  class="input"
                  type="text"
                  placeholder="Search by name, id, batch, squad..."
                  value="${escapeHtml(appState.employeeSearch)}"
                />
              </div>
              <div class="user-menu-list">
                ${renderEmployeeMenuList(appState.employeeSearch, appState.selectedEmployeeId)}
              </div>
            </div>
          `
              : ''
          }
        </div>
      </header>

      <main class="${appState.currentPage === 'dashboard' ? 'layout-single' : 'layout'}">
        ${
          appState.currentPage === 'dashboard'
            ? ''
            : `
          <section class="sidebar">
            <div class="card">
              <div class="card-header">
                <h2>Employee selector</h2>
                <p>Select batch, squad, and employee.</p>
              </div>
              <div class="card-body">
                <label class="field-label" for="employee-select">Employee</label>
                <select id="employee-select" class="select">
                  ${renderEmployeeOptions(appState.selectedEmployeeId)}
                </select>
                <div class="employee-meta">
                  <span class="badge">Batch ${employee.batch}</span>
                  <span class="badge">Squad ${employee.squad}</span>
                </div>
              </div>
            </div>

            <div class="card">
              <div class="card-header">
                <h2>Booking date</h2>
                <p>Choose the date you want to book for.</p>
              </div>
              <div class="card-body">
                <label class="field-label" for="selected-date">Booking date</label>
                <input id="selected-date" type="date" class="input" value="${selectedDateStr}" />
                <div class="date-meta">
                  <div>${formatDateHuman(selectedDate)}</div>
                  <div class="meta-row">
                    <span class="badge">${weekLabel}</span>
                    <span class="badge ${selectedIsTeamDay ? 'badge-success' : 'badge-muted'}">
                      ${selectedIsTeamDay ? 'Team day' : 'Non-team day'}
                    </span>
                  </div>
                </div>
              </div>
            </div>
          </section>
          `
        }

        <section class="main-panel">
          ${renderMainPanel({
            page: appState.currentPage,
            stats,
            selectedDateStr,
            designatedCheck,
            floaterCheck,
            existingBookingOnSelectedDate,
            releaseInfo,
            upcoming,
            history,
            bookings: appState.bookings,
            dayViewDateStr: appState.dayViewDateStr,
            dayViewStats,
          })}
        </section>
      </main>
    </div>
  `

  attachEventHandlers()
}

function escapeHtml(value: string): string {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;')
}

function renderEmployeeMenuList(search: string, selectedId: string): string {
  const q = search.trim().toLowerCase()
  const list = employees
    .slice()
    .sort(
      (a, b) =>
        a.batch - b.batch ||
        a.squad - b.squad ||
        a.name.localeCompare(b.name) ||
        a.id.localeCompare(b.id),
    )
    .filter((e) => {
      if (!q) return true
      const hay = `${e.name} ${e.id} batch ${e.batch} squad ${e.squad} b${e.batch} s${e.squad}`.toLowerCase()
      return hay.includes(q)
    })

  if (list.length === 0) {
    return `<div class="user-menu-empty">No employees match your search.</div>`
  }

  return list
    .map((e) => {
      const active = e.id === selectedId
      return `
        <button
          type="button"
          class="user-menu-item ${active ? 'user-menu-item-active' : ''}"
          data-employee-id="${e.id}"
          role="menuitem"
        >
          <div class="user-menu-item-row">
            <div class="user-menu-item-name">${e.name}</div>
            ${active ? `<div class="user-menu-item-check">✓</div>` : ''}
          </div>
          <div class="user-menu-item-meta">${e.id} · Batch ${e.batch} · Squad ${e.squad}</div>
        </button>
      `
    })
    .join('')
}

function renderMainPanel(args: {
  page: PageId
  stats: DayStats
  selectedDateStr: string
  designatedCheck: { allowed: boolean; reason: string }
  floaterCheck: { allowed: boolean; reason: string }
  existingBookingOnSelectedDate?: Booking
  releaseInfo?: { allowed: boolean; reason: string }
  upcoming: Booking[]
  history: Booking[]
  bookings: Booking[]
  dayViewDateStr: string
  dayViewStats: DayStats
}): string {
  if (args.page === 'dayView') {
    return renderDayViewPanel(args.dayViewDateStr, args.dayViewStats, args.bookings)
  }
  if (args.page === 'employeeInsights') {
    return renderEmployeeInsightsPanel(args.bookings)
  }
  if (args.page === 'analytics') {
    return renderAnalyticsPanel(args.bookings)
  }
  return renderDashboardPanel(args)
}

function renderDashboardPanel(args: {
  stats: DayStats
  selectedDateStr: string
  designatedCheck: { allowed: boolean; reason: string }
  floaterCheck: { allowed: boolean; reason: string }
  existingBookingOnSelectedDate?: Booking
  releaseInfo?: { allowed: boolean; reason: string }
  upcoming: Booking[]
  history: Booking[]
}): string {
  const {
    stats,
    selectedDateStr,
  } = args

  const selectedDate = parseDateOnly(selectedDateStr)
  const weekLabel = getWeekLabel(selectedDate)
  const teamEmployees = employees.filter((e) => isTeamDayForEmployee(e, selectedDate))
  const totalTeamEmployees = teamEmployees.length
  const absentCount = Math.max(0, totalTeamEmployees - stats.designatedActive)
  const batchesWithTeamDay = Array.from(
    new Set(teamEmployees.map((e) => e.batch)),
  ) as BatchId[]
  const designatedUtil = Math.round((stats.designatedActive / DESIGNATED_CAPACITY) * 100)
  const totalUtil = Math.round((stats.totalActive / TOTAL_SEATS) * 100)
  const attendancePct = totalTeamEmployees
    ? Math.round((stats.designatedActive / totalTeamEmployees) * 100)
    : 0

  return `
    <div class="card">
      <div class="card-header">
        <div class="overview-header">
          <div>
            <h2>Day overview</h2>
            <p>Pick a date to see rotation, utilization, and attendance.</p>
          </div>
          <div class="overview-date">
            <label class="field-label" for="overview-date">Date</label>
            <input id="overview-date" type="date" class="input" value="${selectedDateStr}" />
          </div>
        </div>
      </div>
      <div class="card-body">
        <div class="overview-badges">
          <span class="badge">${weekLabel}</span>
          <span class="badge">
            ${
              batchesWithTeamDay.length === 0
                ? 'No team day batches'
                : `Team day: ${batchesWithTeamDay.map((b) => `Batch ${b}`).join(', ')}`
            }
          </span>
          <span class="badge">
            ${totalTeamEmployees > 0 ? `${totalTeamEmployees} scheduled` : '0 scheduled'}
          </span>
        </div>
      </div>
    </div>

    <div class="card">
      <div class="card-header">
        <h2>Seat utilization</h2>
        <p>Designated capacity, floater usage, and total occupancy.</p>
      </div>
      <div class="card-body">
        <div class="grid grid-2">
          <div class="metric-card">
            <div class="metric-top">
              <div>
                <div class="stat-label">Designated seats booked</div>
                <div class="stat-value">${stats.designatedActive} / ${DESIGNATED_CAPACITY}</div>
              </div>
              <div class="metric-kpi">${designatedUtil}%</div>
            </div>
            <div class="progress-track" aria-label="Designated utilization">
              <div class="progress-fill" style="width:${Math.min(100, Math.max(0, designatedUtil))}%"></div>
            </div>
            <div class="stat-caption">Used on team days (max 40).</div>
          </div>

          <div class="metric-card">
            <div class="metric-top">
              <div>
                <div class="stat-label">Total seats used</div>
                <div class="stat-value">${stats.totalActive} / ${TOTAL_SEATS}</div>
              </div>
              <div class="metric-kpi">${totalUtil}%</div>
            </div>
            <div class="progress-track" aria-label="Total occupancy">
              <div class="progress-fill" style="width:${Math.min(100, Math.max(0, totalUtil))}%"></div>
            </div>
            <div class="stat-caption">Designated + floater seats (max 50).</div>
          </div>
        </div>

        <div class="grid grid-3" style="margin-top:10px;">
          <div class="metric-card">
            <div class="stat-label">Floater seats booked</div>
            <div class="stat-value">${stats.floaterActive}</div>
            <div class="stat-caption">Non-team day seats used.</div>
          </div>
          <div class="metric-card">
            <div class="stat-label">Floater available</div>
            <div class="stat-value">${stats.floaterAvailable}</div>
            <div class="stat-caption">
              ${BASE_FLOATER} base + ${stats.designatedReleasedBefore11} released designated − ${stats.floaterActive} booked
            </div>
          </div>
          <div class="metric-card">
            <div class="stat-label">Released designated seats</div>
            <div class="stat-value">${stats.designatedReleasedBefore11}</div>
            <div class="stat-caption">Converted into extra floaters for this day.</div>
          </div>
        </div>
      </div>
    </div>

    <div class="card">
      <div class="card-header">
        <h2>Team-day attendance</h2>
        <p>Absent count is computed from scheduled team-day employees.</p>
      </div>
      <div class="card-body">
        <div class="grid grid-3">
          <div class="metric-card">
            <div class="stat-label">Scheduled</div>
            <div class="stat-value">${totalTeamEmployees}</div>
            <div class="stat-caption">Employees whose batch has a team day.</div>
          </div>
          <div class="metric-card">
            <div class="stat-label">Present (booked designated)</div>
            <div class="stat-value">${stats.designatedActive}</div>
            <div class="stat-caption">${attendancePct}% of scheduled</div>
          </div>
          <div class="metric-card">
            <div class="stat-label">Absent</div>
            <div class="stat-value">${absentCount}</div>
            <div class="stat-caption">
              ${totalTeamEmployees > 0 ? `${stats.designatedActive} / ${totalTeamEmployees} booked` : 'No team day'}
            </div>
          </div>
        </div>
      </div>
    </div>
  `
}

function renderDayViewPanel(dateStr: string, stats: DayStats, bookings: Booking[]): string {
  const dayDate = parseDateOnly(dateStr)
  const rows = bookings
    .filter((b) => b.date === dateStr)
    .sort((a, b) => a.createdAt.localeCompare(b.createdAt))

  const designatedEmployeeIds = new Set<string>()
  const floaterEmployeeIds = new Set<string>()
  for (const b of rows) {
    if (b.type === 'DESIGNATED') designatedEmployeeIds.add(b.employeeId)
    if (b.type === 'FLOATER') floaterEmployeeIds.add(b.employeeId)
  }

  const designatedEmployees = Array.from(designatedEmployeeIds)
    .map((id) => employees.find((e) => e.id === id))
    .filter((e): e is Employee => Boolean(e))
  const floaterEmployees = Array.from(floaterEmployeeIds)
    .map((id) => employees.find((e) => e.id === id))
    .filter((e): e is Employee => Boolean(e))

  return `
    <div class="card">
      <div class="card-header">
        <h2>Day occupancy</h2>
        <p>All bookings across employees for a specific date.</p>
      </div>
      <div class="card-body">
        <div class="day-view-controls">
          <div>
            <label class="field-label" for="day-view-date">Date</label>
            <input id="day-view-date" type="date" class="input" value="${dateStr}" />
          </div>
          <div class="day-view-meta">
            <div>${formatDateHuman(dayDate)}</div>
            <div class="meta-row">
              <span class="badge">Designated: ${stats.designatedActive}</span>
              <span class="badge">Floater: ${stats.floaterActive}</span>
              <span class="badge">Total: ${stats.totalActive} / ${TOTAL_SEATS}</span>
            </div>
          </div>
        </div>

        <div class="grid grid-3 day-insights-row">
          <div>
            <div class="stat-label">Designated seat holders</div>
            <div class="stat-caption">
              ${
                designatedEmployees.length
                  ? `${designatedEmployees.length} employee(s) with team-day bookings`
                  : 'No designated bookings for this date'
              }
            </div>
            <div class="chip-row">
              ${designatedEmployees
                .map(
                  (e) => `
                <span class="chip chip-designated">${e.name} · B${e.batch} / S${e.squad}</span>
              `,
                )
                .join('')}
            </div>
          </div>
          <div>
            <div class="stat-label">Floater seat holders</div>
            <div class="stat-caption">
              ${
                floaterEmployees.length
                  ? `${floaterEmployees.length} employee(s) with floater bookings`
                  : 'No floater bookings for this date'
              }
            </div>
            <div class="chip-row">
              ${floaterEmployees
                .map(
                  (e) => `
                <span class="chip chip-floater">${e.name} · B${e.batch} / S${e.squad}</span>
              `,
                )
                .join('')}
            </div>
          </div>
          <div>
            <div class="stat-label">Quick insight</div>
            <div class="stat-caption">
              ${
                stats.totalActive === 0
                  ? 'No seats booked on this day yet.'
                  : stats.designatedActive >= stats.floaterActive
                    ? 'More designated (team-day) seats than floater seats.'
                    : 'More floater (non-team-day) seats than designated seats.'
              }
            </div>
          </div>
        </div>

        ${
          rows.length === 0
            ? '<p class="empty-state">No bookings for this date yet.</p>'
            : `
          <table class="table">
            <thead>
              <tr>
                <th>Employee</th>
                <th>Batch</th>
                <th>Squad</th>
                <th>Type</th>
                <th>Status</th>
                <th>Created at</th>
                <th>Released at</th>
              </tr>
            </thead>
            <tbody>
              ${rows
                .map((b) => {
                  const emp = employees.find((e) => e.id === b.employeeId)
                  return `
                  <tr>
                    <td>${emp ? emp.name : b.employeeId}</td>
                    <td>${emp ? emp.batch : '-'}</td>
                    <td>${emp ? emp.squad : '-'}</td>
                    <td>${b.type === 'DESIGNATED' ? 'Designated' : 'Floater'}</td>
                    <td>${b.status}</td>
                    <td>${new Date(b.createdAt).toLocaleString()}</td>
                    <td>${b.releasedAt ? new Date(b.releasedAt).toLocaleString() : '-'}</td>
                  </tr>
                `
                })
                .join('')}
            </tbody>
          </table>
        `
        }
      </div>
    </div>
  `
}

function renderEmployeeInsightsPanel(bookings: Booking[]): string {
  const employee =
    employees.find((e) => e.id === appState.selectedEmployeeId) ?? employees[0]

  const empBookings = bookings.filter((b) => b.employeeId === employee.id)
  const total = empBookings.length
  const designated = empBookings.filter((b) => b.type === 'DESIGNATED').length
  const floater = empBookings.filter((b) => b.type === 'FLOATER').length
  const released = empBookings.filter((b) => b.status === 'RELEASED').length

  const designatedPct = total ? Math.round((designated / total) * 100) : 0
  const floaterPct = total ? Math.round((floater / total) * 100) : 0

  return `
    <div class="card">
      <div class="card-header">
        <h2>Employee insights</h2>
        <p>Booking behaviour and breakdown for ${employee.name}.</p>
      </div>
      <div class="card-body">
        <div class="grid grid-3">
          <div class="metric-card">
            <div class="stat-label">Total bookings</div>
            <div class="stat-value">${total}</div>
            <div class="stat-caption">All time in this simulation</div>
          </div>
          <div class="metric-card">
            <div class="stat-label">Designated bookings</div>
            <div class="stat-value">${designated}</div>
            <div class="stat-caption">Team-day reservations (${designatedPct}%)</div>
          </div>
          <div class="metric-card">
            <div class="stat-label">Floater bookings</div>
            <div class="stat-value">${floater}</div>
            <div class="stat-caption">Non-team day seats (${floaterPct}%)</div>
          </div>
        </div>

        <div class="grid grid-3" style="margin-top: 10px;">
          <div class="metric-card">
            <div class="stat-label">Released bookings</div>
            <div class="stat-value">${released}</div>
            <div class="stat-caption">Converted back into capacity</div>
          </div>
          <div class="metric-card">
            <div class="stat-label">Active bookings</div>
            <div class="stat-value">${total - released}</div>
            <div class="stat-caption">Still occupying seats</div>
          </div>
          <div class="metric-card">
            <div class="stat-label">Batch / Squad</div>
            <div class="stat-value">B${employee.batch} • S${employee.squad}</div>
            <div class="stat-caption">Rotation group</div>
          </div>
        </div>

        ${
          empBookings.length === 0
            ? '<p class="empty-state" style="margin-top:10px;">No bookings yet for this employee.</p>'
            : `
          <h3 class="section-title" style="margin-top:12px;">Recent bookings</h3>
          <table class="table">
            <thead>
              <tr>
                <th>Date</th>
                <th>Type</th>
                <th>Status</th>
                <th>Created at</th>
              </tr>
            </thead>
            <tbody>
              ${empBookings
                .slice()
                .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
                .slice(0, 8)
                .map(
                  (b) => `
                <tr>
                  <td>${b.date}</td>
                  <td>${b.type === 'DESIGNATED' ? 'Designated' : 'Floater'}</td>
                  <td>${b.status}</td>
                  <td>${new Date(b.createdAt).toLocaleString()}</td>
                </tr>
              `,
                )
                .join('')}
            </tbody>
          </table>
        `
        }
      </div>
    </div>
  `
}

function renderAnalyticsPanel(bookings: Booking[]): string {
  const total = bookings.length
  const designated = bookings.filter((b) => b.type === 'DESIGNATED').length
  const floater = bookings.filter((b) => b.type === 'FLOATER').length
  const released = bookings.filter((b) => b.status === 'RELEASED').length
  const active = total - released

  const byBatch: Record<BatchId, number> = { 1: 0, 2: 0 }
  const bySquad: Record<string, number> = {}

  for (const b of bookings) {
    const emp = employees.find((e) => e.id === b.employeeId)
    if (!emp) continue
    byBatch[emp.batch]++
    const key = `B${emp.batch}-S${emp.squad}`
    bySquad[key] = (bySquad[key] ?? 0) + 1
  }

  const maxSquadCount = Object.values(bySquad).reduce((m, v) => (v > m ? v : m), 0) || 1

  const squadRows = Object.entries(bySquad)
    .sort((a, b) => b[1] - a[1])
    .map(
      ([key, count]) => `
        <tr>
          <td>${key}</td>
          <td>${count}</td>
          <td>
            <div class="bar-track">
              <div class="bar-fill" style="width: ${(count / maxSquadCount) * 100}%"></div>
            </div>
          </td>
        </tr>
      `,
    )
    .join('')

  return `
    <div class="card">
      <div class="card-header">
        <h2>Organization analytics</h2>
        <p>Global booking trends across all employees and squads.</p>
      </div>
      <div class="card-body">
        <div class="grid grid-3">
          <div class="metric-card">
            <div class="stat-label">Total bookings</div>
            <div class="stat-value">${total}</div>
            <div class="stat-caption">All time in this simulation</div>
          </div>
          <div class="metric-card">
            <div class="stat-label">Active bookings</div>
            <div class="stat-value">${active}</div>
            <div class="stat-caption">Currently occupying seats</div>
          </div>
          <div class="metric-card">
            <div class="stat-label">Released bookings</div>
            <div class="stat-value">${released}</div>
            <div class="stat-caption">Returned to floater pool</div>
          </div>
        </div>

        <div class="grid grid-3" style="margin-top:10px;">
          <div class="metric-card">
            <div class="stat-label">Designated vs Floater</div>
            <div class="stat-value">${designated} / ${floater}</div>
            <div class="stat-caption">Team-day vs non-team-day</div>
          </div>
          <div class="metric-card">
            <div class="stat-label">Batch 1 bookings</div>
            <div class="stat-value">${byBatch[1]}</div>
            <div class="stat-caption">All employees in Batch 1</div>
          </div>
          <div class="metric-card">
            <div class="stat-label">Batch 2 bookings</div>
            <div class="stat-value">${byBatch[2]}</div>
            <div class="stat-caption">All employees in Batch 2</div>
          </div>
        </div>

        ${
          squadRows
            ? `
        <h3 class="section-title" style="margin-top:12px;">Squad booking leaderboard</h3>
        <table class="table">
          <thead>
            <tr>
              <th>Squad</th>
              <th>Bookings</th>
              <th>Relative volume</th>
            </tr>
          </thead>
          <tbody>
            ${squadRows}
          </tbody>
        </table>
        `
            : '<p class="empty-state" style="margin-top:10px;">No bookings yet to analyze.</p>'
        }
      </div>
    </div>
  `
}

function renderEmployeeOptions(selectedId: string): string {
  const groups: { label: string; employees: Employee[] }[] = []
  for (let batch: BatchId = 1; batch <= 2; batch++) {
    for (let squad: SquadId = 1; squad <= 5; squad++) {
      const groupEmployees = employees.filter((e) => e.batch === batch && e.squad === squad)
      groups.push({
        label: `Batch ${batch} • Squad ${squad}`,
        employees: groupEmployees,
      })
    }
  }

  return groups
    .map(
      (g) => `
      <optgroup label="${g.label}">
        ${g.employees
          .map(
            (e) => `
          <option value="${e.id}" ${e.id === selectedId ? 'selected' : ''}>${e.name}</option>
        `,
          )
          .join('')}
      </optgroup>
    `,
    )
    .join('')
}

function toDateTimeLocalValue(date: Date): string {
  const d = new Date(date)
  const year = d.getFullYear()
  const month = String(d.getMonth() + 1).padStart(2, '0')
  const day = String(d.getDate()).padStart(2, '0')
  const hours = String(d.getHours()).padStart(2, '0')
  const minutes = String(d.getMinutes()).padStart(2, '0')
  return `${year}-${month}-${day}T${hours}:${minutes}`
}

function attachEventHandlers() {
  if (!globalClickListenerAttached) {
    globalClickListenerAttached = true
    document.addEventListener('click', () => {
      if (appState.userMenuOpen) {
        appState.userMenuOpen = false
        renderApp()
      }
    })
  }

  const navTabs = document.querySelectorAll<HTMLButtonElement>('.nav-tab')
  navTabs.forEach((btn) => {
    btn.addEventListener('click', () => {
      const page = btn.dataset.page as PageId | undefined
      if (page) {
        appState.currentPage = page
        renderApp()
      }
    })
  })

  const userMenuTrigger = document.querySelector<HTMLButtonElement>('#user-menu-trigger')
  if (userMenuTrigger) {
    userMenuTrigger.addEventListener('click', (e) => {
      e.stopPropagation()
      appState.userMenuOpen = !appState.userMenuOpen
      renderApp()
    })
  }

  const userMenu = document.querySelector<HTMLDivElement>('#user-menu')
  if (userMenu) {
    userMenu.addEventListener('click', (e) => {
      e.stopPropagation()
    })
  }

  const employeeSearch = document.querySelector<HTMLInputElement>('#employee-search')
  if (employeeSearch) {
    employeeSearch.addEventListener('input', (e) => {
      const target = e.target as HTMLInputElement
      appState.employeeSearch = target.value
      renderApp()
      queueMicrotask(() => {
        const next = document.querySelector<HTMLInputElement>('#employee-search')
        next?.focus()
        if (next) next.selectionStart = next.selectionEnd = next.value.length
      })
    })
    queueMicrotask(() => employeeSearch.focus())
  }

  const employeeMenuItems = document.querySelectorAll<HTMLButtonElement>('.user-menu-item')
  employeeMenuItems.forEach((item) => {
    item.addEventListener('click', () => {
      const id = item.dataset.employeeId
      if (id) {
        appState.selectedEmployeeId = id
        appState.userMenuOpen = false
        renderApp()
      }
    })
  })

  const employeeSelect = document.querySelector<HTMLSelectElement>('#employee-select')
  if (employeeSelect) {
    employeeSelect.addEventListener('change', (e) => {
      const target = e.target as HTMLSelectElement
      appState.selectedEmployeeId = target.value
      renderApp()
    })
  }

  const dateInput = document.querySelector<HTMLInputElement>('#selected-date')
  if (dateInput) {
    dateInput.addEventListener('change', (e) => {
      const target = e.target as HTMLInputElement
      if (target.value) {
        appState.selectedDateStr = target.value
        if (appState.currentPage === 'dashboard') {
          appState.dayViewDateStr = target.value
        }
        renderApp()
      }
    })
  }

  const overviewDateInput = document.querySelector<HTMLInputElement>('#overview-date')
  if (overviewDateInput) {
    overviewDateInput.addEventListener('change', (e) => {
      const target = e.target as HTMLInputElement
      if (target.value) {
        appState.selectedDateStr = target.value
        appState.dayViewDateStr = target.value
        renderApp()
      }
    })
  }

  const simNowInput = document.querySelector<HTMLInputElement>('#simulated-now-input')
  if (simNowInput) {
    simNowInput.addEventListener('change', (e) => {
      const target = e.target as HTMLInputElement
      if (target.value) {
        const dt = new Date(target.value)
        if (!isNaN(dt.getTime())) {
          appState.simulatedNow = dt
          renderApp()
        }
      }
    })
  }

  const useSystemBtn = document.querySelector<HTMLButtonElement>('#btn-use-system-time')
  if (useSystemBtn) {
    useSystemBtn.addEventListener('click', () => {
      appState.simulatedNow = new Date()
      appState.selectedDateStr = toDateOnlyString(appState.simulatedNow)
       appState.dayViewDateStr = appState.selectedDateStr
      renderApp()
    })
  }

  const designatedBtn = document.querySelector<HTMLButtonElement>('#btn-designated-book')
  if (designatedBtn) {
    designatedBtn.addEventListener('click', () => {
      if (designatedBtn.hasAttribute('disabled')) return
      createBooking('DESIGNATED')
    })
  }

  const floaterBtn = document.querySelector<HTMLButtonElement>('#btn-floater-book')
  if (floaterBtn) {
    floaterBtn.addEventListener('click', () => {
      if (floaterBtn.hasAttribute('disabled')) return
      createBooking('FLOATER')
    })
  }

  const releaseBtn = document.querySelector<HTMLButtonElement>('#btn-release-booking')
  if (releaseBtn) {
    releaseBtn.addEventListener('click', () => {
      if (releaseBtn.hasAttribute('disabled')) return
      releaseSelectedBooking()
    })
  }

  const openDayViewBtn = document.querySelector<HTMLButtonElement>('#btn-open-day-view')
  if (openDayViewBtn) {
    openDayViewBtn.addEventListener('click', () => {
      appState.currentPage = 'dayView'
      appState.dayViewDateStr = appState.selectedDateStr
      renderApp()
    })
  }

  const themeToggleBtn = document.querySelector<HTMLButtonElement>('#btn-toggle-theme')
  if (themeToggleBtn) {
    themeToggleBtn.addEventListener('click', () => {
      appState.theme = appState.theme === 'dark' ? 'light' : 'dark'
      renderApp()
    })
  }

  const dayViewDateInput = document.querySelector<HTMLInputElement>('#day-view-date')
  if (dayViewDateInput) {
    dayViewDateInput.addEventListener('change', (e) => {
      const target = e.target as HTMLInputElement
      if (target.value) {
        appState.dayViewDateStr = target.value
        renderApp()
      }
    })
  }
}

function createBooking(type: BookingType) {
  const now = appState.simulatedNow
  const employee =
    employees.find((e) => e.id === appState.selectedEmployeeId) ?? employees[0]
  const selectedDateStr = appState.selectedDateStr
  const selectedDate = parseDateOnly(selectedDateStr)
  const stats = getDayStatsForDate(appState.bookings, selectedDate)
  const existingBookingForEmployee = hasBookingForEmployeeOnDate(
    appState.bookings,
    employee.id,
    selectedDateStr,
  )

  const checker = type === 'DESIGNATED' ? canBookDesignated : canBookFloater
  const check = checker({
    employee,
    selectedDate,
    now,
    stats,
    existingBookingForEmployee,
  })

  if (!check.allowed) {
    alert(check.reason)
    return
  }

  const newBooking: Booking = {
    id: `B${bookingCounter++}`,
    employeeId: employee.id,
    date: selectedDateStr,
    type,
    status: 'ACTIVE',
    createdAt: new Date(now).toISOString(),
  }

  appState.bookings = [...appState.bookings, newBooking]
  renderApp()
}

function releaseSelectedBooking() {
  const now = appState.simulatedNow
  const employee =
    employees.find((e) => e.id === appState.selectedEmployeeId) ?? employees[0]
  const selectedDateStr = appState.selectedDateStr

  const existingBookingForEmployee = hasBookingForEmployeeOnDate(
    appState.bookings,
    employee.id,
    selectedDateStr,
  )

  if (!existingBookingForEmployee) {
    alert('No active booking to release for this date.')
    return
  }

  const check = canReleaseBooking(existingBookingForEmployee, now)
  if (!check.allowed) {
    alert(check.reason)
    return
  }

  appState.bookings = appState.bookings.map((b) =>
    b.id === existingBookingForEmployee.id
      ? {
          ...b,
          status: 'RELEASED' as BookingStatus,
          releasedAt: new Date(now).toISOString(),
        }
      : b,
  )
  renderApp()
}

// Initial render
renderApp()

