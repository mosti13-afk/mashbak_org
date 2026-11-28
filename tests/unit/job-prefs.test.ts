import { describe, expect, it } from "vitest";
import { decodePrefs, encodePrefs, fromTemplate, hasPrefs, prefFit, prefsBefore, prefsChange, prefsFromText, prefsOf, type JobPrefs } from "@/lib/job-prefs";
import { regionsOf } from "@/lib/regions";
import { ABOUT_LEAD, findDrafts } from "@/lib/drafts";
import { jobFit, recommendJobs, strongMatch } from "@/lib/recommend";
import { writerNotes } from "@/components/app/ProfileWriter";

// PLAN D95 (Mostafa, 22 Nov 2026: "Mashbakni should learn more about your preferences. Like if you tell them, oh no, I
// want something in the north, hybrid, full time"). The member's own message is read by plain word matching; what it
// states is saved; a job the preferences rule out is not suggested.

const none: JobPrefs = { job_regions: [], job_modes: [], job_types: [], job_manage: null };

describe("prefsFromText: what a member states in a chat message", () => {
  const want = { job_regions: ["north"], job_modes: ["hybrid"], job_types: ["full_time"] };

  it("reads his own example, typed or dictated, in the three languages", () => {
    for (const m of ["oh no, I want something in the north, hybrid, full time", "oh no I want something in the north hybrid full time", "بدي شغل بالشمال هايبرد دوام كامل",
      "لا، بدي شغل بالشمال هايبرد دوام كامل", "لا أنا بدي شغل بالشمال هايبرد دوام كامل", "أريد وظيفة في الشمال، هجينة، بدوام كامل", "אני מחפשת עבודה בצפון, היברידי, משרה מלאה",
      "לא אני רוצה משהו בצפון היברידי משרה מלאה", "I want a job in the north, a hybrid job, full time"]) {
      expect(prefsFromText(m), m).toEqual(want);
    }
  });

  it("reads a short answer made only of values, when it names a work mode or a job type", () => {
    expect(prefsFromText("north, hybrid, full time")).toEqual(want);
    expect(prefsFromText("remote or hybrid")).toEqual({ job_modes: ["hybrid", "remote"] });
    expect(prefsFromText("hybrid")).toEqual({ job_modes: ["hybrid"] });
    expect(prefsFromText("دوام جزئي")).toEqual({ job_types: ["part_time"] });
    expect(prefsFromText("center, hybrid")).toEqual({ job_regions: ["centre"], job_modes: ["hybrid"] });
    // a place alone may answer a question about an event or a member: nothing is saved
    for (const m of ["الشمال", "center", "حيفا", "Tel Aviv", "in Haifa", "Nazareth please"]) expect(prefsFromText(m), m).toBeNull();
  });

  // Code review, 22 Nov 2026: each of these saved the opposite of what the member said. A wrong save hides the jobs
  // the member asked for, so every one of them must save nothing.
  it.each([
    // leaving, stopping, avoiding, outside
    "I want to leave the north", "I want to stop working remotely", "I want to avoid full time", "I want a job outside the north",
    "بدي أترك الشمال", "أبحث عن عمل خارج الشمال", "بدي شغل بعيد عن الشمال", "אני רוצה לעזוב את המרכז", "אני רוצה להפסיק לעבוד מהבית",
    // the negation after the value
    "الشمال ما بناسبني", "دوام كامل ما بناسبني", "הצפון לא מתאים לי", "עבודה מהבית לא מתאים לי", "Full time no longer works for me",
    // negators of the three languages
    "ما عاد بدي دوام كامل", "لم أعد أريد العمل من المنزل", "بطلت بدي شغل عن بعد", "مو حاب دوام كامل", "I don't want to work in the centre", "لا أريد العمل في المركز", "لا أريد الشمال",
    "I can't find a managerial role",
    // "anything but", and a ranking
    "I want anything but onsite", "أفضل العمل الهجين على العمل عن بعد", "I prefer hybrid to remote",
    // second review round: giving up, less, a break, moving from one to the other
    "I want to give up remote work", "I want to drop full time", "I want less work from home", "I need a break from full time work", "I want to end my remote job",
    "بدي أبطل شغل من البيت", "بدي أطلع من الشمال", "بدي شغل أقل من دوام كامل", "منيش حابب شغل من البيت", "ماني حاب شغل عن بعد", "أريد تقليل العمل من المنزل",
    "أريد الاستقالة من وظيفتي بدوام كامل", "אני רוצה לצאת מהמרכז", "אני רוצה לוותר על עבודה מהבית", "אני רוצה להימנע ממשרה מלאה", "אני רוצה פחות עבודה מהבית",
    "I want to switch from full time to part time", "بدي أنتقل من المركز للشمال", "אני רוצה לעבור ממשרה מלאה למשרה חלקית",
    // «لا بدي» without a comma may be "I don't want": not read as "No, I want" (a question for a native ear)
    "لا بدي شغل عن بعد",
    // a statement about the member's role today is not a wish
    "My current role is not managerial. I want a step up", "My role today is not managerial and I want to grow", "This role is not managerial, right?",
    "وظيفتي الحالية غير إدارية وبدي أتقدم", "شغلي اليوم مش إداري", "התפקיד שלי היום לא ניהולי ואני רוצה להתקדם",
    // said and taken back
    "I want remote. Actually not remote",
  ])("never saves the opposite: %s", (m) => {
    expect(prefsFromText(m)).toBeNull();
  });

  it("saves what is wanted and leaves out what is turned down, clause by clause", () => {
    expect(prefsFromText("I want hybrid, not onsite")).toEqual({ job_modes: ["hybrid"] });
    expect(prefsFromText("not looking for onsite, looking for remote")).toEqual({ job_modes: ["remote"] });
    expect(prefsFromText("remote is not for me, I want hybrid")).toEqual({ job_modes: ["hybrid"] });
    expect(prefsFromText("לא רוצה מהמשרד, רוצה היברידי")).toEqual({ job_modes: ["hybrid"] });
    expect(prefsFromText("נמאס לי מהמשרד, רוצה לעבוד מהבית")).toEqual({ job_modes: ["remote"] });
    // one clause that holds both a wish and a "not": nothing, not a guess
    expect(prefsFromText("I don't want onsite and I want hybrid")).toBeNull();
    expect(prefsFromText("تعبت من الشغل من البيت وبدي مكتب")).toBeNull();
  });

  // Not about the work the member wants: people, events, learning, where the member lives, other meanings of a word
  it.each([
    "who works in the north?", "Are there only hybrid jobs?", "events in the north", "hybrid jobs", "مين بشتغل في الشمال؟ بدي أتعرف", "ما أفضل طريقة للعمل عن بعد؟",
    "I want to meet someone who works remote", "I want the entire list of jobs", "أريد وظيفة جديدة", "what is a hybrid role like?",
    "بدي أأكد حضوري في الفعالية", "بدي ألغي حضوري", "أريد حضور الفعاليات في الشمال", "أريد التواصل مع الأعضاء في الشمال", "بدور على ناس بتشتغل بالهايتك بالشمال",
    "אני מחפש אנשים מהצפון", "מחפשת מפגשים בצפון", "I want to join the program in Haifa", "I'm looking for a workshop in Tel Aviv",
    "I live in the north and I want a product role", "I need help with my CV, I worked remotely for Intel North America",
    "אני מחפשת עבודה במרכז פיתוח", "أريد العمل في المركز الطبي", "I want to target the south korean market", "I need a contractor recommendation for my home",
    "I want to learn freelancing", "I want to hear about remote work pros and cons", "I need help with my contract", "I'm looking for a data center role",
    "I want the entire picture of remote work",
    // second review round: hiring and posting a job, advice, a wish for someone else, a question
    "I'm looking for a part time bookkeeper in Haifa", "I'm looking for a full time developer for my team", "I want to post a full time job in Haifa",
    "بدور على محاسب بدوام جزئي لشركتي", "بدي موظف بدوام كامل بحيفا", "بدي أنشر وظيفة بدوام كامل بحيفا", "אני מחפש מפתח במשרה מלאה לצוות שלי", "אני רוצה לפרסם משרה מלאה בחיפה",
    "Looking for a full time accountant in Nazareth", "I need tips for working from home", "I'm looking for advice on remote work", "I need to decide between remote and hybrid",
    "I want to ask my manager for remote work", "I want to prepare for an interview for a remote job", "Do you think I should be looking for a remote job or an onsite one?",
    "Should I be looking for a part time job?", "بدي نصيحة عن العمل عن بعد", "بدي أسأل عن الشغل عن بعد", "אני רוצה טיפים לעבודה מהבית", "I want a remote job for my brother",
    "بدي شغل من البيت لأختي",
    // third review round: hiring a freelancer, "if I want", a quantifier in the place of a job title
    "I need a freelancer", "I'm looking for a freelancer in Haifa", "אני מחפש פרילנסר", "if I want remote", "is it fine if I want hybrid", "as if I want full time",
    "one i want is remote", "لو بدي شغل عن بعد", "מה אני רוצה מהבית", "לה אני רוצה מהבית", "I'm looking for zero remote work", "I'm looking for minimal remote work",
    "I'm looking for limited remote work", "looking for reduced full time work", "I want a way out of full time work", "I'm looking for remote work alternatives",
    "I'm not interested in remote work",
    // words after an Arabic or Hebrew work noun that are not a description of the job
    "بدي شغل أقل من دوام كامل", "بدي شغل بعيد عن الشمال", "بدي وظيفة لأختي في الشمال", "بدي شغل محاسب لشركتي بحيفا", "بدور على وظيفة محاسب بدوام جزئي لشركتي",
    "بدي شغل زي اللي بالشمال بس عن بعد", "بدي شغل غير الشمال", "بدي شغل ثاني غير هجين", "بدي شغل خارج الشمال", "بدي شغل بدل الشمال في المركز", "بدي شغل من دون دوام كامل",
    "أبحث عن عمل مختلف عن العمل عن بعد", "بدي أترك شغل الشمال", "بدي شغل عند أخوي بالشمال", "אני רוצה עבודה אחרת לא בצפון", "אני מחפש עבודה רחוק מהמרכז",
    "אני רוצה עבודה פחות מהבית", "אני מחפש עבודה לאחי בצפון",
  ])("saves nothing from: %s", (m) => {
    expect(prefsFromText(m)).toBeNull();
  });

  it("text other people wrote saves nothing: quoted text, a long pasted message, the app's own prefilled questions", () => {
    expect(prefsFromText('Tell me about this post: "Looking for a part time bookkeeper in Haifa"')).toBeNull();
    expect(prefsFromText("ما رأيك في «أبحث عن وظيفة هجينة في الشمال»")).toBeNull();
    expect(prefsFromText(`I want a hybrid job. ${"Requirements: five years of experience. ".repeat(10)}`)).toBeNull();
    const templates = ["حدّثني عن وظيفة {title} في {company}: هل تناسبني، ومن في مشبك يمكنه التوصية بي؟", "Tell me about the {title} job at {company}: does it fit me, and who in Mashbak could refer me?",
      "ספר לי על משרת {title} ב{company}: האם היא מתאימה לי, ומי במשבק יכול להמליץ עליי?", "اكتب لي رسالة قصيرة لطلب تشبيك 20 دقيقة مع {name}.",
      "Write me a short message to ask {name} for a 20-minute chat.", "כתוב לי הודעה קצרה כדי לבקש מ{name} שיחה של 20 דקות."];
    const hostile = { title: "Looking for a part time bookkeeper in Haifa, I want remote", company: "I prefer hybrid", name: "Sami I Want Remote" };
    for (const t of templates) {
      const m = t.replace("{title}", hostile.title).replace("{company}", hostile.company).replace("{name}", hostile.name);
      expect(fromTemplate(m, templates), m).toBe(true);
      expect(fromTemplate(`${m} وأيضًا بدي هجين`, templates)).toBe(true); // also when the member adds to it
      // and the reader itself saves nothing from it, whoever calls it
      expect(prefsFromText(m), m).toBeNull();
    }
    expect(fromTemplate("I want something in the north, hybrid, full time", templates)).toBe(false);
  });

  it("reads a city as its region, as a whole word only", () => {
    expect(prefsFromText("بدي وظيفة في حيفا أو الناصرة")).toEqual({ job_regions: ["north"] });
    expect(prefsFromText("I'm looking for a job in Tel Aviv or Haifa")).toEqual({ job_regions: ["north", "centre"] });
    expect(prefsFromText("I want a job in Beer Sheva")).toEqual({ job_regions: ["south"] });
    expect(prefsFromText("أبحث عن وظيفة بدوام كامل في منطقة المركز")).toEqual({ job_regions: ["centre"], job_types: ["full_time"] });
    // a job title before "job" is fine: "tira" is not inside it, and a call center is not the centre
    expect(prefsFromText("I want a call center job, part-time")).toEqual({ job_types: ["part_time"] });
    expect(prefsFromText("I'm looking for marketing jobs in Haifa")).toEqual({ job_regions: ["north"] });
    expect(prefsFromText("I want a remote product manager job")).toEqual({ job_modes: ["remote"] });
    expect(prefsFromText("I want something in the north with a hybrid setup")).toEqual({ job_regions: ["north"], job_modes: ["hybrid"] });
    expect(prefsFromText("بدي شغل بالشمال وبدي يكون هجين")).toEqual({ job_regions: ["north"], job_modes: ["hybrid"] });
  });

  it("reads managing people, not product or project management, and 'no' only from a wish", () => {
    expect(prefsFromText("I'd like to manage a team")).toEqual({ job_manage: "yes" });
    expect(prefsFromText("אני רוצה תפקיד ניהולי במרכז")).toEqual({ job_regions: ["centre"], job_manage: "yes" });
    expect(prefsFromText("I prefer an individual contributor role, not managerial")).toEqual({ job_manage: "no" });
    expect(prefsFromText("I don't want to manage a team")).toEqual({ job_manage: "no" });
    expect(prefsFromText("I want a role that is not managerial")).toEqual({ job_manage: "no" });
    expect(prefsFromText("אני רוצה תפקיד לא ניהולי")).toEqual({ job_manage: "no" });
    expect(prefsFromText("I want a product management role in Haifa")).toEqual({ job_regions: ["north"] });
    // "I don't want a non managerial role" is a wish FOR one: two negations are not read
    expect(prefsFromText("I don't want a non managerial role")).toBeNull();
    // «إداري» and «وظيفة إدارية» are usually an administrative job: not read at all
    for (const m of ["بدي شغل مساعد إداري", "أريد وظيفة إدارية", "لا أريد عملا إداريا", "مش وظيفة إدارية", "أريد دورًا غير إداري"]) expect(prefsFromText(m), m).toBeNull();
  });

  it("reads kinds of work by their phrases", () => {
    expect(prefsFromText("I'm looking for contract work, remote")).toEqual({ job_modes: ["remote"], job_types: ["contract"] });
    expect(prefsFromText("أنا أفضّل العمل عن بُعد وبدوام جزئي")).toEqual({ job_modes: ["remote"], job_types: ["part_time"] });
    expect(prefsFromText("I prefer remote")).toEqual({ job_modes: ["remote"] });
    expect(prefsFromText("I'm looking for a fully remote position")).toEqual({ job_modes: ["remote"] });
    expect(prefsFromText("بدي اشتغل من البيت")).toEqual({ job_modes: ["remote"] });
    expect(prefsFromText("أفضّل العمل الهجين")).toEqual({ job_modes: ["hybrid"] });
    // Hebrew "remotely" holds the letters of "far": it is still read
    expect(prefsFromText("אני רוצה לעבוד מרחוק")).toEqual({ job_modes: ["remote"] });
    expect(prefsFromText("מחפשת עבודה מרחוק במשרה מלאה")).toEqual({ job_modes: ["remote"], job_types: ["full_time"] });
    expect(prefsFromText("ok so I want a hybrid job in the north")).toEqual({ job_regions: ["north"], job_modes: ["hybrid"] });
    expect(prefsFromText("I'm interested in remote work")).toEqual({ job_modes: ["remote"] });
    expect(prefsFromText("I want freelance work")).toEqual({ job_types: ["freelance"] });
    expect(prefsFromText("بدي شغل فريلانس")).toEqual({ job_types: ["freelance"] });
  });

  // Arabic and Hebrew describe the job after the work noun. Letting free words stand there saved the opposite («شغل برا
  // الشمال», «עבודה שאינה מרחוק») and "near home" as "from home", so for now such a sentence saves nothing (a known
  // limit, PLAN D95); the English shape, where the title stands before "job", is read.
  it.each([
    "بدي شغل جديد بالشمال", "أريد وظيفة جديدة في الشمال بدوام كامل", "بدي وظيفة مدير منتج بالشمال", "بدي شغل محاسبة بحيفا بدوام جزئي", "אני מחפש עבודה חדשה בצפון",
    "אני מחפשת משרת ניהול מוצר בצפון",
    "بدي شغل برا الشمال", "أريد وظيفة دون دوام كامل", "أريد وظيفة دون العمل من المكتب", "بدي شغل فش فيه دوام كامل", "بدي شغل بلاش دوام كامل", "بدي شغل عكس عن بعد",
    "אני רוצה עבודה שאינה מרחוק", "אני מחפש עבודה שאינה מהבית", "אני מחפש עבודה מלבד משרה מלאה", "אני מחפש עבודה זולת מרחוק", "אני מחפש עבודה הרחק מהבית",
    "אני רוצה עבודה שתחליף משרה מלאה", "بدي شغل قريب من البيت", "أريد وظيفة قريبة من المنزل", "بدي شغل قريب من البيت بالشمال", "بدي شغل إلها بالشمال", "بدي شغل إله عن بعد",
    "بدي شغل عشان أخوي بالشمال", "بدي شغل منشان أختي بحيفا", "بدي شغل كرمال أخوي بالشمال", "بدي شغل يناسب أختي بالشمال", "بدي شغل مشان ابني عن بعد",
    "אני מחפש עבודה בשביל אחי בצפון", "אני מחפשת עבודה עבור בעלי בצפון", "מחפש לתפקיד מפתח במשרה מלאה", "אני מחפש לתפקיד מנהל מוצר בצפון",
    "אני מחפש עבודה נוספת על משרה מלאה", "אני רוצה עבודה אחרי משרה מלאה", "am i looking for a remote job",
  ])("an Arabic or Hebrew wish with other words after the work noun saves nothing: %s", (m) => {
    expect(prefsFromText(m)).toBeNull();
  });

  it("the English shape, with the title before the work noun, is read", () => {
    expect(prefsFromText("I want a new job in the north")).toEqual({ job_regions: ["north"] });
    expect(prefsFromText("I'm looking for a product manager job in Haifa, hybrid")).toEqual({ job_regions: ["north"], job_modes: ["hybrid"] });
  });

  it("is quick on the longest message it reads", () => {
    const t = performance.now();
    for (let i = 0; i < 20; i++) prefsFromText(`I want ${"north ".repeat(48)}`);
    expect(performance.now() - t).toBeLessThan(1500);
  });
});

describe("prefsOf, prefsChange and the header code", () => {
  it("drops unknown values and tells what would change", () => {
    const now = prefsOf({ job_regions: ["north", "mars"], job_modes: null, job_types: ["full_time"], job_manage: "maybe" });
    expect(now).toEqual({ job_regions: ["north"], job_modes: [], job_types: ["full_time"], job_manage: null });
    expect(hasPrefs(now)).toBe(true);
    expect(hasPrefs(none)).toBe(false);
    expect(prefsChange(now, { job_regions: ["north"], job_types: ["full_time"] })).toBeNull();
    expect(prefsChange(now, { job_regions: ["north"], job_modes: ["hybrid"] })).toEqual({ job_modes: ["hybrid"] });
    expect(prefsChange(now, { job_manage: "no" })).toEqual({ job_manage: "no" });
  });

  it("round-trips through the response header, with what the kinds held before, and ignores anything else", () => {
    const p = { job_regions: ["north", "centre"], job_modes: ["hybrid"], job_types: ["full_time"], job_manage: "no" } as const;
    expect(encodePrefs({ ...p, job_regions: [...p.job_regions], job_modes: [...p.job_modes], job_types: [...p.job_types] })).toBe("region=north,centre;mode=hybrid;type=full_time;manage=no");
    expect(decodePrefs("region=north,centre;mode=hybrid;type=full_time;manage=no")).toEqual(p);
    // what a kind held before may be nothing: an empty list and "any" are written, so "Undo" can put them back
    const before = prefsBefore({ job_regions: [], job_modes: ["remote"], job_types: [], job_manage: null }, { job_regions: ["north"], job_modes: ["hybrid"], job_manage: "no" });
    expect(before).toEqual({ job_regions: [], job_modes: ["remote"], job_manage: null });
    expect(encodePrefs(before)).toBe("region=;mode=remote;manage=any");
    expect(decodePrefs("region=;mode=remote;manage=any")).toEqual(before);
    expect(decodePrefs("region=mars;mode=<script>;x=1;bio=hello")).toEqual({ job_regions: [], job_modes: [] });
    expect(decodePrefs("")).toBeNull();
    expect(decodePrefs(null)).toBeNull();
  });
});

describe("prefFit: a job against the preferences", () => {
  const p: JobPrefs = { job_regions: ["north"], job_modes: ["hybrid"], job_types: ["full_time"], job_manage: null };
  const job = { location: "Haifa, Israel", work_mode: "hybrid", job_type: "full_time", is_managerial: false, source: "member" };

  it("fits, misses, or stays open", () => {
    expect(prefFit(job, p)).toBe("fit");
    expect(prefFit({ ...job, location: "Tel Aviv" }, p)).toBe("miss");
    expect(prefFit({ ...job, work_mode: "onsite" }, p)).toBe("miss");
    expect(prefFit({ ...job, job_type: "part_time" }, p)).toBe("miss");
    expect(prefFit(job, none)).toBe("open");
  });

  it("a remote job fits any region, and an unknown place is not ruled out", () => {
    const q = { ...p, job_modes: [] };
    expect(prefFit({ ...job, location: "Tel Aviv", work_mode: "remote" }, q)).toBe("fit");
    expect(prefFit({ ...job, location: "Israel" }, { ...none, job_regions: ["north"] })).toBe("open");
  });

  it("'onsite' from a company careers site is not known, so it rules nothing out", () => {
    const careers = { ...job, source: "careers", work_mode: "onsite" };
    expect(prefFit(careers, { ...none, job_modes: ["hybrid"] })).toBe("open");
    expect(prefFit({ ...careers, work_mode: "remote" }, { ...none, job_modes: ["hybrid"] })).toBe("miss");
    expect(prefFit({ ...job, work_mode: "onsite" }, { ...none, job_modes: ["hybrid"] })).toBe("miss");
  });

  it("'full_time' from a careers site is the import's default too: not known", () => {
    const careers = { ...job, source: "careers", job_type: "full_time" };
    expect(prefFit(careers, { ...none, job_types: ["part_time"] })).toBe("open");
    expect(prefFit(careers, { ...none, job_types: ["full_time"] })).toBe("open");
    expect(prefFit({ ...careers, job_type: "part_time" }, { ...none, job_types: ["full_time"] })).toBe("miss");
    expect(prefFit(job, { ...none, job_types: ["part_time"] })).toBe("miss"); // a member's post says what it is
  });

  it("a place that names several regions fits when one is wanted; names are whole words", () => {
    const north = { ...none, job_regions: ["north"] } as JobPrefs;
    expect(regionsOf("Tel Aviv / Haifa")).toEqual(["north", "centre"]);
    expect(prefFit({ ...job, location: "Tel Aviv / Haifa" }, north)).toBe("fit");
    expect(regionsOf("Tirat Carmel, Israel")).toEqual([]); // not Tira
    expect(prefFit({ ...job, location: "Tirat Carmel, Israel" }, { ...none, job_regions: ["south"] })).toBe("open");
    expect(regionsOf("عرعرة النقب")).toEqual(["south"]); // the longer name wins over "عرعرة" in the north
    expect(regionsOf("بحيفا")).toEqual(["north"]);
    expect(regionsOf("")).toEqual([]);
  });

  it("managing people: 'no' rules managerial jobs out, 'yes' rules nothing out", () => {
    expect(prefFit({ ...job, is_managerial: true }, { ...none, job_manage: "no" })).toBe("miss");
    expect(prefFit({ ...job, is_managerial: true }, { ...none, job_manage: "yes" })).toBe("fit");
    expect(prefFit(job, { ...none, job_manage: "yes" })).toBe("open");
  });
});

describe("job suggestions follow the preferences", () => {
  const viewer = { career_goals: [], headline: "Data Engineer", years_experience: 5, sector: "Tech", city: null, interests: [], current_interests: [], company_id: null };
  const j = (o: Record<string, unknown>) => ({ company_id: null, is_managerial: false, title: "Data Engineer", description: "", insiders_count: 0, location: "Haifa", city: null, work_mode: "hybrid", job_type: "full_time", source: "member", ...o });

  it("a job a preference rules out is not suggested, whatever else fits", () => {
    const v = { ...viewer, job_regions: ["north"], job_modes: ["hybrid"] };
    const fit = jobFit(j({}), v, []);
    expect(strongMatch(fit.why)).toBe(true);
    expect(fit.why).toEqual([{ key: "role" }, { key: "prefs" }]);
    const miss = jobFit(j({ location: "Tel Aviv" }), v, []);
    expect(miss.why).toEqual([]);
    expect(miss.score).toBeLessThan(fit.score / 5);
    const picked = recommendJobs([j({ id: "a", location: "Tel Aviv" }), j({ id: "b" }), j({ id: "c", work_mode: "onsite" })], v, [], { limit: 5, matchedOnly: true });
    expect(picked.map((r) => (r.j as { id?: string }).id)).toEqual(["b"]);
  });

  it("without preferences nothing changes", () => {
    expect(jobFit(j({ location: "Tel Aviv" }), viewer, []).why).toEqual([{ key: "role" }]);
  });
});

describe("a suggested About me in the chat", () => {
  it("is found by its introducing line and is never offered to send to a member", () => {
    for (const l of ["ar", "en", "he"] as const) {
      const about = "I lead data teams at an insurance company and help analysts grow into leads.";
      const d = findDrafts(`[Lina](/ar/app/members/11111111-1111-4111-8111-111111111111) is close.\n\n${ABOUT_LEAD[l]}:\n\n«${about}»`);
      expect(d).toEqual([{ text: about, kind: "about" }]);
    }
  });

  it("a message to a member stays a message", () => {
    const d = findDrafts("A message for [Lina Khoury](/en/app/members/11111111-1111-4111-8111-111111111111):\n\n«Hello Lina, I would like to hear about your path into product. Would 20 minutes suit you?»");
    expect(d[0]?.kind).toBeUndefined();
    expect(d[0]?.to?.name).toBe("Lina Khoury");
  });
});

describe("the profile writer's three short questions", () => {
  it("become notes that say what each answer answers; empty answers add nothing", () => {
    expect(writerNotes(["I lead a data team", "", "  Happy to talk\nwith newcomers "])).toBe("What I do today: I lead a data team\nWhat members should know about me: Happy to talk with newcomers");
    expect(writerNotes(["", "", ""])).toBe("");
    expect(writerNotes(["x".repeat(400)]).length).toBe("What I do today: ".length + 300);
  });
});

describe("the CV excerpt the model reads (review 22 Nov 2026)", () => {
  it("holds no email, link, phone or ID number; years and short numbers stay", async () => {
    const { cvForModel } = await import("@/server/storage/cv-text");
    const cv = "Rana Test | rana.test@example.com | 054-696-6164 | +972 4 991 2345 | ID 123456789 | born 03/07/1990 | linkedin.com/in/rana-test https://rana.example.com\nFP&A analyst 2016 - 2019, team of 12, budget of 3 million\n2016-2019\n2019-2023";
    const out = cvForModel(cv, 1200);
    expect(out).toBe("Rana Test | | | | ID | born | FP&A analyst 2016 - 2019, team of 12, budget of 3 million 2016-2019 2019-2023");
    // a long CV without spaces is cut before it is read
    const t = performance.now();
    cvForModel("a-".repeat(10_000), 1200);
    expect(performance.now() - t).toBeLessThan(200);
    expect(out).not.toMatch(/\d{5,}|@|linkedin|https?:/);
    expect(cvForModel(null, 100)).toBe("");
    expect(cvForModel("x".repeat(50), 10)).toHaveLength(10);
  });
});
