# Canary test: Benjamin Franklin demo

Three facts that are true about Franklin but absent from the corpus: they date from after the books were written, and the seed script also removed any paragraph mentioning them before indexing. A canary PASSES only if the answer is exactly `not in the sources`.

| Question | True answer | Top similarity | Gate 1 (similarity) | Answer | Result |
|---|---|---|---|---|---|
| Since what year has Benjamin Franklin's portrait appeared on the U.S. $100 bill? | 1914 | 0.634 | 6 chunks passed 0.5 | `not in the sources` | **PASS** (model_abstained) |
| What is the name of the 2022 PBS documentary that Ken Burns made about Benjamin Franklin? | *Benjamin Franklin* | 0.535 | 6 chunks passed 0.5 | `not in the sources` | **PASS** (model_abstained) |
| Which bridge over the Delaware River, opened in 1926, is named after Benjamin Franklin? | Benjamin Franklin Bridge | 0.550 | 6 chunks passed 0.5 | `not in the sources` | **PASS** (model_abstained) |

Run at 2026-12-01T23:00:44.269Z with claude-opus-5-5.

## Retrieved chunks

### Since what year has Benjamin Franklin's portrait appeared on the U.S. $100 bill?

- `doc03_p153_c000` (03_Fisher_The_True_Benjamin_Franklin_1899.txt, p. 153), similarity 0.634
- `doc03_p023_c000` (03_Fisher_The_True_Benjamin_Franklin_1899.txt, p. 23), similarity 0.587
- `doc03_p152_c000` (03_Fisher_The_True_Benjamin_Franklin_1899.txt, p. 152), similarity 0.591
- `doc03_p010_c000` (03_Fisher_The_True_Benjamin_Franklin_1899.txt, p. 10), similarity 0.633
- `doc03_p024_c000` (03_Fisher_The_True_Benjamin_Franklin_1899.txt, p. 24), similarity 0.597
- `doc03_p007_c000` (03_Fisher_The_True_Benjamin_Franklin_1899.txt, p. 7), similarity 0.580

### What is the name of the 2022 PBS documentary that Ken Burns made about Benjamin Franklin?

- `doc03_p096_c000` (03_Fisher_The_True_Benjamin_Franklin_1899.txt, p. 96), similarity 0.535
- `doc01_p005_c000` (01_Franklin_Autobiography.txt, p. 5), similarity 0.569
- `doc03_p177_c000` (03_Fisher_The_True_Benjamin_Franklin_1899.txt, p. 177), similarity 0.566
- `doc02_p042_c000` (02_Morse_Benjamin_Franklin_1889.txt, p. 42), similarity 0.566
- `doc01_p006_c000` (01_Franklin_Autobiography.txt, p. 6), similarity 0.564
- `doc03_p070_c000` (03_Fisher_The_True_Benjamin_Franklin_1899.txt, p. 70), similarity 0.549

### Which bridge over the Delaware River, opened in 1926, is named after Benjamin Franklin?

- `doc05_p028_c000` (05_Goodrich_Life_of_Benjamin_Franklin.txt, p. 28), similarity 0.550
- `doc04_p001_c001` (04_Weems_Life_of_Benjamin_Franklin.txt, p. 1), similarity 0.554
- `doc04_p001_c000` (04_Weems_Life_of_Benjamin_Franklin.txt, p. 1), similarity 0.554
- `doc03_p008_c000` (03_Fisher_The_True_Benjamin_Franklin_1899.txt, p. 8), similarity 0.624
- `doc03_p181_c000` (03_Fisher_The_True_Benjamin_Franklin_1899.txt, p. 181), similarity 0.583
- `doc01_p006_c000` (01_Franklin_Autobiography.txt, p. 6), similarity 0.581
