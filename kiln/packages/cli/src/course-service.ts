// r69 T028, T029 (FR-017, design w8): how long the words of a step are kept, for the page and for the terminal.
import { ageOutCourses, coursesKept, type CoursesKept } from "#server/insight/course.ts";
import { COURSE_DAYS, courseDays, goodCourseDays, MOST_COURSE_DAYS, setCourseDays } from "#server/insight/course-settings.ts";
import { Fault, twice, type ToConfirm } from "./confirm.ts";

export interface CoursesAt { own: string; name: string; hostDir: string; me: string }
export interface Courses extends CoursesKept { days: number; usual: number; most: number }
export const coursesOf = (hostDir: string, own: string): Courses => ({ days: courseDays(hostDir, own), usual: COURSE_DAYS, most: MOST_COURSE_DAYS, ...coursesKept(hostDir, own) });
const many = (n: number, one: string): string => `${n} ${one}${n === 1 ? "" : "s"}`;
/** Fewer days take text away for good, so that is asked twice when there is some. A step that works now keeps its text until it ends. */
export async function keepCourses(o: CoursesAt, a: { days?: unknown; confirmed?: unknown }): Promise<{ done: "courses-kept"; courses: Courses } | ToConfirm> {
  const days = a.days, was = courseDays(o.hostDir, o.own); if (!goodCourseDays(days)) throw new Fault(400, `say how many days, from 0 to ${MOST_COURSE_DAYS}. 0 is: only while the step runs`, { field: "days" }); if (days === was) throw new Fault(422, "this is how it is already: nothing would change");
  const go = async (): Promise<{ done: "courses-kept"; courses: Courses }> => { setCourseDays(o.hostDir, o.own, days, o.me); ageOutCourses(o.hostDir, o.own); return { done: "courses-kept", courses: coursesOf(o.hostDir, o.own) }; }; if (days > was) return go();
  const goes = coursesKept(o.hostDir, o.own, days);
  return twice(a, { no: "Leave it as it is", title: days === 0 ? `Keep the text of steps of ${o.name} only while the step runs?` : `Keep the text of steps of ${o.name} for ${many(days, "day")}, not ${was}?`, says: [goes.steps === 0 ? "Nothing is deleted now. What is older than that goes from then on." : `The text of ${many(goes.steps, "step")} of ${many(goes.features, "feature")} is deleted now. It cannot be brought back.`, "Documents, commits, decisions and costs stay."] }, ["courses-kept", o.own, was, days], go);
}
