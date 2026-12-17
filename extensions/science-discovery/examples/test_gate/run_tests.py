import os, math
from xml.etree import ElementTree as ET
from cases import pairs
from solver import solve

suite = ET.Element("testsuite")
for i, (x, y) in enumerate(pairs):
    case = ET.SubElement(suite, "testcase", classname="signed", name=f"case{i}")
    try:
        if solve(x, y) != math.gcd(x, y):
            ET.SubElement(case, "failure")
    except Exception:
        ET.SubElement(case, "error")
ET.ElementTree(suite).write(os.environ["SCIENCE_AGENT_JUNIT_XML"], encoding="utf-8")
