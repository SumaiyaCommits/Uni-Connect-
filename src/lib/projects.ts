// Shared rules for projects and applications. No database imports, so both
// the pages and the API routes can use the same lists and checks.

export const PROJECT_TYPES = [
    "CSE499 · Capstone",
    "CSE299 · Capstone",
    "Research opening",
    "Research assistantship",
] as const;

export const DOMAINS = [
    "Web & Accessibility",
    "Web Development",
    "AI & Machine Learning",
    "Cybersecurity",
    "IoT & Embedded Systems",
    "Other",
] as const;

export const PROJECT_STATUSES = ["pending", "ongoing", "complete"] as const;

export const APPLICATION_STATUSES = [
    "Pending",
    "Under review",
    "Shortlisted",
    "Approved",
    "Rejected",
] as const;

export type ProjectType = (typeof PROJECT_TYPES)[number];
export type Domain = (typeof DOMAINS)[number];
export type ProjectStatus = (typeof PROJECT_STATUSES)[number];
export type ApplicationStatus = (typeof APPLICATION_STATUSES)[number];

// The student dashboard filters by these three groups.
export function categoryOf(type: string): "capstone" | "research" | "assistantship" {
    if (type.includes("Capstone")) return "capstone";
    if (type === "Research assistantship") return "assistantship";
    return "research";
}

export type ProjectInput = {
    title: string;
    description: string;
    type: ProjectType;
    domain: Domain;
    status: ProjectStatus;
    course: string;
    requiredSkills: string[];
    minCgpa: number;
    availableSlots: number;
    archived: boolean;
};

export const PROJECT_DEFAULTS = {
    domain: "Other",
    status: "pending",
    course: "",
    requiredSkills: [] as string[],
    minCgpa: 0,
    availableSlots: 1,
    archived: false,
} as const;

// Checks the fields a faculty member sends. With partial = true (editing),
// only the fields that are present are checked.
export function parseProjectInput(
    body: Record<string, unknown>,
    partial: boolean
): { value: Partial<ProjectInput>; error?: string } {
    const out: Partial<ProjectInput> = {};
    const has = (key: string) => body[key] !== undefined;
    const fail = (error: string) => ({ value: {}, error });

    if (!partial || has("title")) {
        const title = String(body.title ?? "").trim();
        if (!title || title.length > 120) {
            return fail("Please enter a title (up to 120 characters).");
        }
        out.title = title;
    }

    if (!partial || has("description")) {
        const description = String(body.description ?? "").trim();
        if (!description || description.length > 3000) {
            return fail("Please enter a description (up to 3000 characters).");
        }
        out.description = description;
    }

    if (!partial || has("type")) {
        if (!(PROJECT_TYPES as readonly string[]).includes(String(body.type))) {
            return fail("Please choose a valid project type.");
        }
        out.type = body.type as ProjectType;
    }

    if (has("domain")) {
        if (!(DOMAINS as readonly string[]).includes(String(body.domain))) {
            return fail("Please choose a valid domain.");
        }
        out.domain = body.domain as Domain;
    }

    if (has("status")) {
        if (!(PROJECT_STATUSES as readonly string[]).includes(String(body.status))) {
            return fail("Please choose a valid status.");
        }
        out.status = body.status as ProjectStatus;
    }

    if (has("course")) {
        const course = String(body.course ?? "").trim();
        if (course.length > 100) return fail("The course name is too long.");
        out.course = course;
    }

    if (has("requiredSkills")) {
        if (!Array.isArray(body.requiredSkills)) {
            return fail("Required skills must be a list.");
        }
        const seen = new Set<string>();
        const skills: string[] = [];
        for (const raw of body.requiredSkills) {
            const skill = String(raw).trim().replace(/\s+/g, " ");
            if (!skill) continue;
            if (skill.length > 40) return fail("A skill name is too long (40 characters max).");
            if (seen.has(skill.toLowerCase())) continue;
            seen.add(skill.toLowerCase());
            skills.push(skill);
        }
        if (skills.length > 20) return fail("Please add at most 20 skills.");
        out.requiredSkills = skills;
    }

    if (has("minCgpa")) {
        const cgpa = Number(body.minCgpa);
        if (!Number.isFinite(cgpa) || cgpa < 0 || cgpa > 4) {
            return fail("Minimum CGPA must be between 0.00 and 4.00.");
        }
        out.minCgpa = Math.round(cgpa * 100) / 100;
    }

    if (has("availableSlots")) {
        const slots = Number(body.availableSlots);
        if (!Number.isInteger(slots) || slots < 1 || slots > 999) {
            return fail("Available slots must be between 1 and 999.");
        }
        out.availableSlots = slots;
    }

    if (has("archived")) {
        if (typeof body.archived !== "boolean") return fail("Invalid archive value.");
        out.archived = body.archived;
    }

    return { value: out };
}