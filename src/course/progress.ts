import { create } from 'zustand'
import { createJSONStorage, persist } from 'zustand/middleware'
import type { StateStorage } from 'zustand/middleware'

/**
 * Per-reader progress kept in this browser only. Storage can be missing or
 * throw (private windows, blocked site data), so every access is guarded and
 * the course works without it.
 */
const safeLocalStorage: StateStorage = {
  getItem: (name) => {
    try {
      return window.localStorage.getItem(name)
    } catch {
      return null
    }
  },
  setItem: (name, value) => {
    try {
      window.localStorage.setItem(name, value)
    } catch {
      // Progress simply is not remembered.
    }
  },
  removeItem: (name) => {
    try {
      window.localStorage.removeItem(name)
    } catch {
      // Nothing to remove.
    }
  },
}

type ExerciseProgress = { code: string; passed: boolean }
export type QuizAnswer = { option: number; correct: boolean }

type ProgressState = {
  /** Predict-then-observe choices, by prediction id. */
  predictions: Record<string, number>
  /** Quiz answers: quiz id → question index → chosen option and whether it was right. */
  quizAnswers: Record<string, Record<number, QuizAnswer>>
  /** Number of questions in each quiz, recorded when the quiz renders. */
  quizTotals: Record<string, number>
  exercises: Record<string, ExerciseProgress>
  choosePrediction: (id: string, option: number) => void
  clearPrediction: (id: string) => void
  answerQuestion: (quizId: string, question: number, answer: QuizAnswer) => void
  registerQuiz: (quizId: string, total: number) => void
  saveExerciseCode: (id: string, code: string) => void
  markExercise: (id: string, passed: boolean) => void
  reset: () => void
}

export const useProgress = create<ProgressState>()(
  persist(
    (set) => ({
      predictions: {},
      quizAnswers: {},
      quizTotals: {},
      exercises: {},
      choosePrediction: (id, option) => set((state) => ({ predictions: { ...state.predictions, [id]: option } })),
      clearPrediction: (id) =>
        set((state) => ({
          predictions: Object.fromEntries(Object.entries(state.predictions).filter(([key]) => key !== id)),
        })),
      answerQuestion: (quizId, question, answer) =>
        set((state) => ({
          quizAnswers: { ...state.quizAnswers, [quizId]: { ...state.quizAnswers[quizId], [question]: answer } },
        })),
      registerQuiz: (quizId, total) =>
        set((state) =>
          state.quizTotals[quizId] === total ? state : { quizTotals: { ...state.quizTotals, [quizId]: total } },
        ),
      saveExerciseCode: (id, code) =>
        set((state) => ({
          exercises: { ...state.exercises, [id]: { passed: state.exercises[id]?.passed ?? false, code } },
        })),
      markExercise: (id, passed) =>
        set((state) => ({
          exercises: {
            ...state.exercises,
            // A pass is kept even if a later edit breaks the code again.
            [id]: { code: state.exercises[id]?.code ?? '', passed: passed || (state.exercises[id]?.passed ?? false) },
          },
        })),
      reset: () => set({ predictions: {}, quizAnswers: {}, quizTotals: {}, exercises: {} }),
    }),
    {
      name: 'dentro-del-bucle:progreso',
      version: 1,
      storage: createJSONStorage(() => safeLocalStorage),
      partialize: ({ predictions, quizAnswers, quizTotals, exercises }) => ({
        predictions,
        quizAnswers,
        quizTotals,
        exercises,
      }),
    },
  ),
)

type CompletionInput = Pick<ProgressState, 'quizAnswers' | 'quizTotals' | 'exercises'>

/** A module is complete when every quiz question has been answered correctly and every exercise passes. */
export function isModuleComplete(state: CompletionInput, quizId: string, exerciseIds: ReadonlyArray<string>): boolean {
  const total = state.quizTotals[quizId]
  if (total === undefined) {
    return false
  }
  const answers = state.quizAnswers[quizId] ?? {}
  for (let question = 0; question < total; question += 1) {
    if (!answers[question]?.correct) {
      return false
    }
  }
  return exerciseIds.every((id) => state.exercises[id]?.passed === true)
}
