"""Department -> map section default (design-v2 6.2). V3 replaces this with the shelf allocator."""
import re

SECTION_CATEGORY = {
    "SH-CS-1": "Computer Science",
    "SH-CS-2": "Computer Science",
    "SH-EC-1": "Electronics",
    "SH-ME-1": "Mechanical Engineering",
    "SH-PH-1": "Physics & Math",
    "SH-CE-1": "Civil & Structures",
    "SH-REF-1": "General Reference",
}
_BY_DEPT = {
    "AI-DS": "SH-CS-2", "CSBS": "SH-CS-2",
    "ECE": "SH-EC-1", "BME": "SH-EC-1",
    "MECH": "SH-ME-1", "MCTR": "SH-ME-1", "MAINTENANCE": "SH-ME-1",
    "EEE": "SH-PH-1",
    "CIVIL": "SH-CE-1", "GARDEN": "SH-CE-1", "MATHS": "SH-CE-1", "PHYSICS": "SH-CE-1",
    "CHEMISTRY": "SH-CE-1", "S&H": "SH-CE-1",
}


def default_section(dept: str, call_no_clean: str | None, resource_type: str) -> str:
    if (resource_type or "").lower() == "reference":
        return "SH-REF-1"
    d = (dept or "").strip().upper()
    if d == "CSE":
        m = re.match(r"^(\d{1,3})(\.\d+)?", call_no_clean or "")
        return "SH-CS-1" if m and float(m.group(0)) < 6 else "SH-CS-2"
    return _BY_DEPT.get(d, "SH-REF-1")
