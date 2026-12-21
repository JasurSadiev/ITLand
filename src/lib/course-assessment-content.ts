/** Practical instructions and rubric. Theory questions and keys stay private. */
export const testOneInstructions = `Build a Study Session Planner.

1. Ask for a fictional name and a study topic. Remove spaces at the start and end of each answer.
2. Ask for whole-number study minutes and convert the answer with int(). For this task, minutes will be 0 or more.
3. Ask whether to add a 10-minute break. Ignore uppercase letters and spaces at the ends of the answer.
4. If the answer is yes, add 10 minutes and show “Break: added”. Otherwise, keep the time and show “Break: not added”.
5. Display the name, topic and total minutes. Test both paths and present your work to your teacher.

Example: Nova, Python, 30, yes → Break: added; Name: Nova; Topic: Python; Total minutes: 40.
Example: Rex, Design, 20, no → Break: not added; Total minutes: 20.

The Hub runner uses one input per line, entered before running. The test itself does not run or upload your code.`;
export const practicalCriteria = [
  'Does the program run and ask all four questions?',
  'Are answers cleaned and minutes converted correctly?',
  'Do both decisions and their break messages work?',
  'Is the total calculated correctly for both paths?',
  'Does the summary show the correct details, and were both paths tested?',
] as const;
export type AssessmentQuestion = { prompt: string; options: string[] };
export type Assessment = { id: string; template_id: string; title: string; student_id: string; student_name: string; assigned_at: string; submitted: boolean; released: boolean; theory_total: number; theory_score: number | null; practical_score: number | null; practical_marks: number[] | null; feedback: string | null; strengths: string | null; next_steps: string | null };
export type AssessmentDetail = { id: string; title: string; instructions: string; questions: AssessmentQuestion[] | null; submitted: boolean; released: boolean };
export type AssessmentTemplate = { id: string; title: string; question_count: number; assigned: boolean };
