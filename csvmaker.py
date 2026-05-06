import random

INPUT_FILE = "labels.csv"
OUTPUT_PREFIX = "labels"
ROWS_PER_FILE = 500
MAX_LINES = 500000  # cap

valid_lines = []

print("Loading lines...\n")

with open(INPUT_FILE, "r", encoding="utf-8", errors="ignore") as f:
    for i, line in enumerate(f):
        if i >= MAX_LINES:
            break
        valid_lines.append(line)

print(f"Total loaded rows: {len(valid_lines)}")


# --- shuffle ---
indices = list(range(len(valid_lines)))
random.shuffle(indices)


# --- generate files ---
file_count = 0

for start in range(0, len(indices), ROWS_PER_FILE):
    chunk_idx = indices[start:start + ROWS_PER_FILE]
    sample = [valid_lines[j] for j in chunk_idx]

    out_name = f"{OUTPUT_PREFIX}{file_count}.csv"

    with open(out_name, "w", encoding="utf-8") as out:
        out.writelines(sample)

    print(f"Created {out_name}")
    file_count += 1