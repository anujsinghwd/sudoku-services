// src/utils/generateSudoku.ts

export type Difficulty = "easy" | "medium" | "hard";

interface SudokuResult {
    board: number[][];
    solution: number[][];
}

const SIZE = 9;
const EMPTY = 0;

/**
 * Generate Sudoku board with difficulty
 */
export const generateSudokuBoard = (
    difficulty: Difficulty
): SudokuResult => {
    const solution = createEmptyBoard();
    fillBoard(solution);

    const board = deepCopy(solution);
    removeCells(board, difficulty);

    return { board, solution };
};

/**
 * Create 9x9 empty board
 */
const createEmptyBoard = (): number[][] =>
    Array.from({ length: SIZE }, () =>
        Array(SIZE).fill(EMPTY)
    );

/**
 * Deep copy board
 */
const deepCopy = (board: number[][]): number[][] =>
    board.map((row) => [...row]);

/**
 * Check if number placement is valid
 */
const isSafe = (
    board: number[][],
    row: number,
    col: number,
    num: number
): boolean => {
    // Check row
    for (let i = 0; i < SIZE; i++) {
        if (board[row][i] === num) return false;
    }

    // Check column
    for (let i = 0; i < SIZE; i++) {
        if (board[i][col] === num) return false;
    }

    // Check 3x3 box
    const startRow = row - (row % 3);
    const startCol = col - (col % 3);

    for (let i = 0; i < 3; i++) {
        for (let j = 0; j < 3; j++) {
            if (
                board[startRow + i][startCol + j] === num
            )
                return false;
        }
    }

    return true;
};

/**
 * Shuffle numbers 1-9
 */
const shuffle = (arr: number[]) => {
    for (let i = arr.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [arr[i], arr[j]] = [arr[j], arr[i]];
    }
};

/**
 * Backtracking algorithm to fill board
 */
const fillBoard = (board: number[][]): boolean => {
    for (let row = 0; row < SIZE; row++) {
        for (let col = 0; col < SIZE; col++) {
            if (board[row][col] === EMPTY) {
                const numbers = [1, 2, 3, 4, 5, 6, 7, 8, 9];
                shuffle(numbers);

                for (const num of numbers) {
                    if (isSafe(board, row, col, num)) {
                        board[row][col] = num;

                        if (fillBoard(board)) {
                            return true;
                        }

                        board[row][col] = EMPTY;
                    }
                }

                return false;
            }
        }
    }

    return true;
};

/**
 * Remove cells based on difficulty
 */
const removeCells = (
    board: number[][],
    difficulty: Difficulty
) => {
    let cellsToRemove: number;

    switch (difficulty) {
        case "easy":
            cellsToRemove = 35;
            break;
        case "medium":
            cellsToRemove = 45;
            break;
        case "hard":
            cellsToRemove = 55;
            break;
        default:
            cellsToRemove = 40;
    }

    while (cellsToRemove > 0) {
        const row = Math.floor(Math.random() * SIZE);
        const col = Math.floor(Math.random() * SIZE);

        if (board[row][col] !== EMPTY) {
            board[row][col] = EMPTY;
            cellsToRemove--;
        }
    }
};
