// Configurable ATS rubric. Weights must sum to 100.
// This produces an ESTIMATED compatibility score from transparent rules.
// It has NOT been validated against any real employer's ATS.
export const ATS_RUBRIC = {
  weights: {
    keywords: 35, // keyword coverage (skills, action verbs, quantified results; or job keywords if a job is selected)
    sections: 20, // required sections & contact details present
    skills: 25, // job-relevant skills (closest role profile, or the selected job's required skills)
    readability: 20, // length, bullets, headings, formatting hazards
  },
  targets: {
    distinctSkills: 12,
    distinctActionVerbs: 8,
    quantifiedBullets: 3,
    idealWordRange: [250, 900],
    maxWordsHard: 1300,
  },
  disclaimer:
    "This is an estimated compatibility score computed from transparent rules. It is not a guarantee of how any real employer's ATS will rank your resume, and it has not been validated against real ATS systems.",
};
