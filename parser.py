import json
import re
import argparse


def clean_text(text):
    """
    Remove UTF-16 null characters and trim spaces.
    """
    if not text:
        return text
    return text.replace("\u0000", "").strip()


def parse_node(line):
    """
    Parse a single line of the agent browser output.
    """
    node = {
        "type": None,
        "label": None,
        "ref": None,
        "url": None,
        "level": None,
        "children": []
    }

    line = clean_text(line)

    # element type
    m = re.match(r'-\s*([a-zA-Z]+)', line)
    if m:
        node["type"] = m.group(1)

    # label
    m = re.search(r'"([^"]+)"', line)
    if m:
        node["label"] = clean_text(m.group(1))

    # ref attribute
    m = re.search(r'\[ref=([^\]]+)\]', line)
    if m:
        node["ref"] = m.group(1)

    # level attribute
    m = re.search(r'\[level=(\d+)\]', line)
    if m:
        node["level"] = int(m.group(1))

    # url
    m = re.search(r'/url:\s*(\S+)', line)
    if m:
        node["url"] = m.group(1)

    # remove empty fields
    return {k: v for k, v in node.items() if v not in [None, "", []] or k == "children"}


def convert_tree(lines):
    """
    Convert indentation structure to nested JSON.
    """
    root = {"children": []}
    stack = [(-1, root)]

    for raw_line in lines:

        if not raw_line.strip():
            continue

        indent = len(raw_line) - len(raw_line.lstrip())
        line = raw_line.strip()

        node = parse_node(line)

        # find correct parent
        while stack and stack[-1][0] >= indent:
            stack.pop()

        parent = stack[-1][1]
        parent["children"].append(node)

        stack.append((indent, node))

    return root["children"]


def main(input_file, output_file):

    # read file safely
    with open(input_file, "r", encoding="utf-8", errors="ignore") as f:
        lines = f.readlines()

    tree = convert_tree(lines)

    # write json
    with open(output_file, "w", encoding="utf-8") as f:
        json.dump(tree, f, indent=100, ensure_ascii=False)

    print(f"✅ JSON written to {output_file}")


if __name__ == "__main__":

    parser = argparse.ArgumentParser(
        description="Convert Agent Browser text output to clean JSON"
    )

    parser.add_argument("input", help="Input TXT file")
    parser.add_argument("output", help="Output JSON file")

    args = parser.parse_args()

    main(args.input, args.output)