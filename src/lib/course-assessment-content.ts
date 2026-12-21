/** Public question text only. The teacher supplies the answer key privately. */
export const testOneQuestions = [
  { prompt: 'Which instruction displays a message?', options: ['input("Hello")', 'print("Hello")', 'int("Hello")'] },
  { prompt: 'Which line starts a score at zero?', options: ['score == 0', 'score = 0', '0 = score'] },
  { prompt: 'What does input() give you?', options: ['A number every time', 'Only True or False', 'The answer as text'] },
  { prompt: 'How can you turn the text "8" into a whole number?', options: ['int("8")', '"8".upper()', 'print("8")'] },
  { prompt: 'What does print(8 - 3) display?', options: ['11', '5', '83'] },
  { prompt: 'If name = "Nova", which line displays Hello, Nova!?', options: ['print("Hello, name!")', 'print("Hello, {name}!")', 'print(f"Hello, {name}!")'] },
  { prompt: 'What does "  hello  ".strip() return?', options: ['"hello"', '"  HELLO  "', '"h e l l o"'] },
  { prompt: 'If place = "station", which line displays STATION?', options: ['print(place.strip())', 'print("place")', 'print(place.upper())'] },
  { prompt: 'In a condition, what does == do?', options: ['Stores a value', 'Checks if two values are equal', 'Asks for an answer'] },
  { prompt: 'What does this code display?\nanswer = "no"\nif answer == "yes":\n    print("Start")\nelse:\n    print("Wait")', options: ['Wait', 'Start', 'Both Start and Wait'] },
] as const;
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
