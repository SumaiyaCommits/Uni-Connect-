// Rules for student applications. No database imports.

export const MIN_STATEMENT = 20;
export const MAX_STATEMENT = 1500;

// Accepts "Python, React" or ["Python", "React"] and returns a clean list.
export function parseSkills(input: unknown): { skills: string[]; error?: string } {
    let raw: string[] = [];
    if (typeof input === "string") {
        raw = input.split(/[,\n]/);
    } else if (Array.isArray(input)) {
        raw = input.map((item) => String(item));
    } else if (input !== undefined && input !== null) {
        return { skills: [], error: "Skills must be a list." };
    }

    const seen = new Set<string>();
    const skills: string[] = [];
    for (const item of raw) {
        const skill = item.trim().replace(/\s+/g, " ");
        if (!skill) continue;
        if (skill.length > 40) {
            return { skills: [], error: "A skill name is too long (40 characters max)." };
        }
        if (seen.has(skill.toLowerCase())) continue;
        seen.add(skill.toLowerCase());
        skills.push(skill);
    }
    if (skills.length > 15) {
        return { skills: [], error: "Please list at most 15 skills." };
    }
    return { skills };
}

// How much of the project's required skills the student listed (0 to 100).
export function matchPercent(studentSkills: string[], required: string[]) {
    if (required.length === 0) return 100;
    const have = new Set(studentSkills.map((s) => s.toLowerCase()));
    const hits = required.filter((r) => have.has(r.toLowerCase())).length;
    return Math.round((hits / required.length) * 100);
}

export function daysAgo(date: Date) {
    return Math.max(0, Math.floor((Date.now() - date.getTime()) / 86_400_000));
}

// A student can take an application back until a decision has been made.
export const WITHDRAWABLE_STATUSES = ["Pending", "Under review", "Shortlisted"] as const;

export function canWithdraw(status: string) {
    return (WITHDRAWABLE_STATUSES as readonly string[]).includes(status);
}