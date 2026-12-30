"use client";
// v10: the crew app's own words in English or Spanish. What Mike types (job names, steps, notes) shows as he typed it.
// t("English words") gives the Spanish when it's picked; a phrase that isn't in the list stays in English.
import { useSyncExternalStore } from "react";

export type Lang = "en" | "es";
const KEY = "isola-crew-lang";
const EVT = "isola:crew-lang";
const read = (): Lang => { try { return localStorage.getItem(KEY) === "es" ? "es" : "en"; } catch { return "en"; } };
const sub = (cb: () => void) => { window.addEventListener(EVT, cb); window.addEventListener("storage", cb); return () => { window.removeEventListener(EVT, cb); window.removeEventListener("storage", cb); }; };
export const setLang = (l: Lang) => { try { localStorage.setItem(KEY, l); } catch { /* private mode */ } window.dispatchEvent(new Event(EVT)); };
export const locale = () => (typeof window !== "undefined" && read() === "es" ? "es-US" : "en-US");

const ES: Record<string, string> = {
  Today: "Hoy", Schedule: "Horario", "My hours": "Mis horas", Payments: "Pagos", "Sign out": "Salir", Crew: "Equipo", "THM jobs": "THM jobs", Receipts: "Recibos",
  "Signed in as {n}": "Usuario: {n}", tomorrow: "mañana", today: "hoy", yesterday: "ayer", Tomorrow: "Mañana",
  // clock
  "On the clock": "Trabajando", "on the clock": "trabajando", "Which job are you on?": "¿En qué trabajo estás?", "Time clock": "Reloj", "{n} hrs today": "{n} h hoy", "{n} hrs": "{n} h",
  "Clock in": "Marcar entrada", "Clock out": "Marcar salida", "since {n}": "desde {n}", "No job tagged": "Sin trabajo", "What did you get done? (optional)": "¿Qué hiciste? (opcional)", "Note (optional)": "Nota (opcional)", "Add a note": "Agregar nota",
  "Which job?": "¿Qué trabajo?", "No jobs are open for time right now. Ask Mike.": "No hay trabajos abiertos ahora. Pregúntale a Mike.", "Clocked in": "Entrada marcada", "Clocked out — {n} hrs": "Salida marcada — {n} h",
  "You're already clocked in.": "Ya marcaste entrada.", "That job isn't open for time right now. Ask Mike.": "Ese trabajo no está abierto ahora. Pregúntale a Mike.", "You're not clocked in.": "No has marcado entrada.",
  "Pick the job first.": "Primero escoge el trabajo.", "Couldn't clock in.": "No se pudo marcar entrada.", "Couldn't clock out.": "No se pudo marcar salida.",
  // today
  "{n} job today": "{n} trabajo hoy", "{n} jobs today": "{n} trabajos hoy", "Nothing today · next is {n}": "Nada hoy · sigue {n}", "Nothing on the schedule": "Nada en el horario", "Start the route": "Ver la ruta",
  "No jobs today": "No hay trabajo hoy", "Check the Schedule tab for what's coming up.": "Mira Horario para ver lo que viene.", "Tasks from Mike": "Tareas de Mike", "Tasks on your other jobs": "Tareas en tus otros trabajos",
  "Punch list": "Detalles pendientes", "Punch list on your other jobs": "Pendientes en tus otros trabajos", "Next up · {n}": "Sigue · {n}", "Coming up": "Próximos días", "All your jobs": "Todos tus trabajos", "Next: {n}": "Próximo: {n}",
  "Day {a} of {b}": "Día {a} de {b}", "you're on it": "te toca", "{n} to do": "{n} por hacer", "To do": "Por hacer", Tools: "Herramientas", Materials: "Materiales", Directions: "Cómo llegar", "Open job": "Abrir trabajo", You: "Tú", "Crew: {n}": "Equipo: {n}",
  "Show all {n}": "Ver todo ({n})", "Show fewer": "Ver menos",
  // job page
  Back: "Atrás", "From Mike": "De Mike", "Update from Mike": "Aviso de Mike", "Update {n}: ": "Aviso {n}: ", "This job isn't open to the crew right now.": "Este trabajo no está abierto ahora.", "Ask Mike if you need it.": "Pregúntale a Mike si lo necesitas.",
  "No signal. Saved at {n}.": "Sin señal. Guardado a las {n}.", "No signal, and this job isn't saved on your phone yet.": "Sin señal, y este trabajo no está guardado en tu teléfono.", "Try again": "Intentar de nuevo",
  "Whole job": "Todo el trabajo", "Before the job": "Antes del trabajo", "Other days": "Otros días", Close: "Cerrar", "Nothing to do this day.": "Nada por hacer este día.", "Mike hasn't added any steps yet.": "Mike no ha puesto pasos todavía.",
  "Add something": "Agregar algo", "What needs doing?": "¿Qué falta por hacer?", Add: "Agregar", "Tools to bring": "Herramientas que llevar", "All done": "Todo listo", "{a} of {b}": "{a} de {b}", "You bring": "Tú lo traes", "{n} brings": "Lo trae {n}", "From {n}": "De {n}",
  "Done by {n}": "Hecho por {n}", "Got by {n}": "Lo tiene {n}", "added by {n}": "agregado por {n}", "By {n}": "Para el {n}", "High priority": "Urgente", "Show {n} already done": "Ver {n} ya hechos", "Hide {n} already done": "Ocultar {n} ya hechos",
  Places: "Lugares", "Job phases": "Etapas", "The work": "El trabajo", "Days on the schedule": "Días en el horario", "None coming up": "Ninguno", "No upcoming days.": "No hay más días.", Photos: "Fotos", "Show less": "Ver menos", "Show all {n} notes": "Ver las {n} notas", "Show the latest": "Ver el último", "Show {n} older": "Ver {n} anteriores",
  // schedule, hours, payments
  "Next two weeks": "Próximas dos semanas", Everyone: "Todos", "Just me": "Solo yo", "You're not on anything yet": "No tienes nada todavía", "Nothing scheduled": "Nada programado", "New days show up here as soon as Mike puts them on the calendar.": "Los días salen aquí cuando Mike los pone en el calendario.",
  "This week": "Esta semana", "Last week": "Semana pasada", "Balance owed": "Te deben", "from {n}": "desde {n}", "No job": "Sin trabajo", "No hours logged": "Sin horas", "You're paid up": "Todo pagado", "Something look wrong? Tell Mike — he can fix a punch from his side.": "¿Algo está mal? Dile a Mike y él lo corrige.",
  "Payments aren't available yet — check back soon.": "Los pagos no están disponibles todavía.", "Still owed": "Falta pagar", "Paid to you": "Pagado a ti", "Payments received": "Pagos recibidos", Payment: "Pago", "No payments recorded yet": "Sin pagos todavía", "Paid work": "Trabajo pagado", "{n} day": "{n} día", "{n} days": "{n} días", "Nothing marked paid yet": "Nada pagado todavía", "Something look wrong? Tell Mike.": "¿Algo está mal? Dile a Mike.",
  // PIN clock
  "Time Clock": "Reloj", "Enter your PIN": "Pon tu PIN", Continue: "Seguir", Switch: "Cambiar", "Pick a job": "Escoge un trabajo", "No active jobs right now.": "No hay trabajos activos.", hide: "ocultar", details: "detalles", "You're paid up.": "Todo pagado.", "Hours post straight to the job when you clock out.": "Tus horas se guardan cuando marcas salida.",
  "Pick the job you're working on.": "Escoge el trabajo en que estás.", "That PIN didn't work.": "Ese PIN no funcionó.", "Too many wrong PINs. The clock is locked here for 15 minutes — call Mike if you're stuck.": "Demasiados intentos. El reloj está bloqueado 15 minutos. Llama a Mike si necesitas ayuda.",
  "Couldn't clock in — try again.": "No se pudo marcar entrada. Intenta otra vez.", "Couldn't clock out — try again.": "No se pudo marcar salida. Intenta otra vez.", "Clocked out — {n} hrs logged": "Salida marcada — {n} h guardadas",
};
type Vars = Record<string, string | number>;
const put = (s: string, v?: Vars) => (v ? s.replace(/\{(\w+)\}/g, (_, k) => String(v[k] ?? "")) : s);

export function useT() {
  const lang = useSyncExternalStore<Lang>(sub, read, () => "en");
  const t = (en: string, v?: Vars) => put(lang === "es" ? ES[en] ?? en : en, v);
  return { t, lang };
}
