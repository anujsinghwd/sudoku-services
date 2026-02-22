/**
 * ELO Rating System
 * Standard K-factor: 32 for new players, 24 for established, 16 for masters
 */

const K_FACTOR = 32;

interface EloResult {
    newWinnerRating: number;
    newLoserRating: number;
    winnerDelta: number;
    loserDelta: number;
}

/**
 * Calculate expected score for playerA vs playerB
 */
const expectedScore = (ratingA: number, ratingB: number): number => {
    return 1 / (1 + Math.pow(10, (ratingB - ratingA) / 400));
};

/**
 * Calculate new ELO ratings after a match
 */
export const calculateElo = (
    winnerRating: number,
    loserRating: number,
    kFactor: number = K_FACTOR
): EloResult => {
    const expectedWinner = expectedScore(winnerRating, loserRating);
    const expectedLoser = expectedScore(loserRating, winnerRating);

    const winnerDelta = Math.round(kFactor * (1 - expectedWinner));
    const loserDelta = Math.round(kFactor * (0 - expectedLoser));

    return {
        newWinnerRating: Math.max(100, winnerRating + winnerDelta),
        newLoserRating: Math.max(100, loserRating + loserDelta),
        winnerDelta,
        loserDelta,
    };
};
