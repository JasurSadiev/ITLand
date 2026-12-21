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
export const testTwoInstructions = `Build a Study Task List.

1. Start with an empty list and show a menu: add, show, or quit.
2. Ask for a choice. Remove spaces at the ends and ignore uppercase letters. Keep showing the menu until the user chooses quit.
3. When the user chooses add, ask for a task and add it to the list. Ignore an empty task and show a helpful message.
4. When the user chooses show, display every task with a for loop. If the list is empty, say so.
5. For any other choice, show a helpful message. Test adding, showing, an empty list, an invalid choice and quitting. Present your work to your teacher.

Use simple Python. The Hub runner accepts one input per line before running. The test does not upload or automatically grade your code.`;
export const testTwoCriteria = [
  'Does the program show a clear menu and accept a choice?',
  'Does the loop continue until the user chooses quit?',
  'Can a non-empty task be added to a list?',
  'Does show use a for loop and handle an empty list?',
  'Are choices cleaned, invalid choices handled, and the required paths tested?',
] as const;
export function practicalCriteriaForTest(title: string): readonly string[] | null {
  if (title === 'Python Beginner · Test 1' || title === 'Test 1') return practicalCriteria;
  if (title === 'Python Beginner · Test 2' || title === 'Test 2') return testTwoCriteria;
  return null;
}
export type AssessmentQuestion = { prompt: string; options: string[] };
export type Assessment = { id: string; template_id: string; title: string; student_id: string; student_name: string; assigned_at: string; submitted: boolean; released: boolean; theory_total: number; theory_score: number | null; practical_score: number | null; practical_marks: number[] | null; feedback: string | null; strengths: string | null; next_steps: string | null };
export type AssessmentDetail = { id: string; title: string; instructions: string; questions: AssessmentQuestion[] | null; submitted: boolean; released: boolean };
export type AssessmentTemplate = { id: string; title: string; question_count: number; assigned: boolean };
