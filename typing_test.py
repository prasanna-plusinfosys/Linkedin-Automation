import time
import random
import sys

def random_delay(min_ms, max_ms):
    delay = random.uniform(min_ms / 1000, max_ms / 1000)
    time.sleep(delay)
    return delay * 1000  # return in ms for logging

def split_word_into_chunks(word):
    chunks = []
    index = 0
    while index < len(word):
        remaining = len(word) - index
        if remaining <= 2:
            chunk_size = remaining
        else:
            chunk_size = random.randint(2, 3)
        chunks.append(word[index:index + chunk_size])
        index += chunk_size
    return chunks

def simulate_human_typing(message):
    print("🎯 Simulating updated human typing speeds (JS equivalent)")
    print("=" * 60)
    print(f"Message: {message}")
    print("=" * 60)
    
    words = message.split(' ')
    start_time = time.time()
    total_delay_ms = 0
    
    for i, word in enumerate(words):
        # Typo chance ~1%
        if random.random() < 0.01 and len(word) > 3:
            typo_word = word[:-1] + chr(97 + random.randint(0, 25))
            print(f"Typing typo chunk: {typo_word}", end='', flush=True)
            random_delay(40, 100)
            print("\\b", end='', flush=True)  # backspace sim
            random_delay(60, 140)
            print(word[-1], end='', flush=True)
        else:
            chunks = split_word_into_chunks(word)
            for j, chunk in enumerate(chunks):
                print(chunk, end='', flush=True)
                if j < len(chunks) - 1:
                    chunk_delay = random_delay(40, 100)
                    total_delay_ms += chunk_delay
        
        if i < len(words) - 1:
            print(' ', end='', flush=True)
        
        # Word pause
        is_end_sentence = any(word.endswith(p) for p in '.!?')
        is_mid_pause = any(word.endswith(p) for p in ',;:')
        if is_end_sentence:
            pause = random_delay(180, 350)
        elif is_mid_pause:
            pause = random_delay(100, 200)
        else:
            pause = random_delay(30, 90)
        total_delay_ms += pause
    
    end_time = time.time()
    total_time = (end_time - start_time) * 1000
    print("\\n")
    print("📊 Timing Report:")
    print(f"Total typing time: {total_time:.1f}ms")
    print(f"Total delay time: {total_delay_ms:.1f}ms")
    print(f"Avg speed: ~{len(message)/total_time*60000:.1f} chars/min")
    print("-" * 60)

if __name__ == "__main__":
    sample_message = """Hi John, great to see your PM experience at XYZ Corp. PMPeople AI-enabled EPPM platform aligning with all 40 PMI processes (schedule, cost, scope, resources, risk, etc.). As a PMP, you may find it valuable. I'd be glad to learn about your PM interests. Regards, Jose https://www.pmpeople.ai"""
    simulate_human_typing(sample_message)
    
    # Run multiple times for avg
    print("\\n🔄 Running 3x for average...")
    times = []
    for _ in range(3):
        start = time.time()
        simulate_human_typing(sample_message)
        times.append((time.time() - start) * 1000)
    print(f"Avg of 3 runs: {sum(times)/len(times):.1f}ms")

