import type { CharacterProfile } from "@/modules/scripts/screenplay/workspace-model";
export type ProfileField = Exclude<
  keyof CharacterProfile,
  "id" | "hidden" | "referenceId" | "sharedNoteKey" | "appearances"
>;
export const PROFILE_LABELS: Record<string, string> = {
  description: "Character description",
  ageRange: "Age range",
  role: "Story role",
  background: "Background",
  personality: "Personality",
  motivation: "Motivation",
  arc: "Character arc",
};
export const CORE_PROFILE_FIELDS = [
  "description",
  "ageRange",
  "role",
  "background",
  "personality",
  "motivation",
  "arc",
] as const;
export const STORY_ROLES = [
  "Protagonist",
  "Antagonist",
  "Supporting",
  "Deuteragonist",
  "Mentor",
  "Foil",
  "Minor",
];
export const IDENTITY_FIELDS: {
  key: ProfileField;
  label: string;
  prompt: string;
}[] = [
  {
    key: "appearance",
    label: "Physical appearance",
    prompt: "How do we recognize them in a room?",
  },
  {
    key: "voice",
    label: "Voice & speech",
    prompt: "Their rhythm, vocabulary, and what they leave unsaid.",
  },
  {
    key: "personality",
    label: "Personality",
    prompt: "How does it feel to spend time with them?",
  },
  {
    key: "distinctive",
    label: "Distinctive details",
    prompt: "A gesture, an object, a way of seeing the world.",
  },
];
export const DEVELOPMENT_GROUPS: {
  id: string;
  title: string;
  subtitle: string;
  fields: { key: ProfileField; label: string; prompt: string }[];
}[] = [
  {
    id: "background",
    title: "Where they come from",
    subtitle: "The experiences that shaped them.",
    fields: [
      {
        key: "background",
        label: "Background",
        prompt: "The story before the story begins.",
      },
      {
        key: "childhood",
        label: "Childhood",
        prompt: "Where did they grow up? What stayed with them?",
      },
      {
        key: "family",
        label: "Family",
        prompt: "Who raised them, and who do they call family?",
      },
      {
        key: "education",
        label: "Education",
        prompt: "What did they learn, in school or outside it?",
      },
      {
        key: "experiences",
        label: "Previous experiences",
        prompt: "The lives they have already lived.",
      },
      {
        key: "lifeEvents",
        label: "Defining moments",
        prompt: "The events they divide their life into before and after.",
      },
    ],
  },
  {
    id: "personality",
    title: "Who they are",
    subtitle: "The qualities that make them complicated.",
    fields: [
      {
        key: "positiveTraits",
        label: "Positive traits",
        prompt: "What draws people toward them?",
      },
      {
        key: "negativeTraits",
        label: "Negative traits",
        prompt: "What makes them difficult to be close to?",
      },
      {
        key: "strengths",
        label: "Strengths",
        prompt: "What can they do that others cannot?",
      },
      {
        key: "weaknesses",
        label: "Weaknesses",
        prompt: "Where are their blind spots?",
      },
      {
        key: "habits",
        label: "Habits",
        prompt: "What do they do without thinking?",
      },
      { key: "fears", label: "Fears", prompt: "What are they afraid to face?" },
      {
        key: "contradictions",
        label: "Contradictions",
        prompt: "Where do their actions disagree with their beliefs?",
      },
    ],
  },
  {
    id: "motivation",
    title: "What drives them",
    subtitle: "The distance between wanting and needing.",
    fields: [
      {
        key: "want",
        label: "What they want",
        prompt: "The thing they are actively chasing.",
      },
      {
        key: "need",
        label: "What they need",
        prompt: "What would actually make them whole?",
      },
      {
        key: "motivation",
        label: "Motivation",
        prompt: "Why does this matter so much to them?",
      },
      {
        key: "obstacle",
        label: "What stands in the way",
        prompt: "The person, circumstance, or belief holding them back.",
      },
      {
        key: "stakes",
        label: "If they fail",
        prompt: "What do they stand to lose?",
      },
    ],
  },
  {
    id: "arc",
    title: "How they change",
    subtitle: "Trace the person they become.",
    fields: [
      {
        key: "arc",
        label: "Character arc",
        prompt: "Their journey in a few sentences.",
      },
      {
        key: "startingState",
        label: "Starting state",
        prompt: "Who are they when we first meet them?",
      },
      {
        key: "beliefs",
        label: "Initial beliefs",
        prompt: "What do they believe that the story will challenge?",
      },
      {
        key: "internalConflict",
        label: "Internal conflict",
        prompt: "The argument happening inside them.",
      },
      {
        key: "turningPoint",
        label: "Turning point",
        prompt: "What makes staying the same impossible?",
      },
      {
        key: "transformation",
        label: "Transformation",
        prompt: "What changes, and what does it cost?",
      },
      {
        key: "finalState",
        label: "Final state",
        prompt: "Who are they when we leave them?",
      },
    ],
  },
];
export const RELATIONSHIP_TYPES = [
  "Family",
  "Friends",
  "Romantic",
  "Enemies",
  "Colleagues",
  "Mentor/student",
  "Allies",
  "Other",
];
