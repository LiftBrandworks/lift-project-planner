export type Service = {
  id: string;
  title: string;
  description: string;
  price: string;
};

export type QuestionOption = {
  id: string;
  label: string;
};

export type Question = {
  id: keyof PlannerAnswers;
  title: string;
  type: "single" | "multi";
  options: QuestionOption[];
};

export type ContactDetails = {
  name: string;
  businessName: string;
  email: string;
  websiteUrl: string;
  notes: string;
};

export type PlannerAnswers = {
  need: string;
  website: string;
  priority: string;
  assets: string[];
  budget: string;
};

export type Recommendation = {
  mainService: Service;
  extras: Service[];
  explanation: string;
  nextStep: string;
};

export type StoredSubmission = {
  id: string;
  createdAt: string;
  answers: PlannerAnswers;
  contact: ContactDetails;
  recommendation: Recommendation;
};
// StoredSubmission above describes legacy records in the browser-only admin view.
export type Answers = Record<string, string | string[]>;
export type Field = {
  id: string;
  label: string;
  kind:
    | "single"
    | "multi"
    | "text"
    | "textarea"
    | "email"
    | "tel"
    | "url"
    | "budget"
    | "select";
  options?: Record<string, string>;
  optional?: boolean;
  hint?: string;
  autoComplete?: string;
};
export type Page = {
  id: string;
  section: number;
  title: string;
  fields: Field[];
  note?: string;
};
export type Submission = {
  id: string;
  answers: Answers;
  tracking: Record<string, string>;
};
