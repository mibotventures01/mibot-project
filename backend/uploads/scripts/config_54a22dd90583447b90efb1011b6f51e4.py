import os
import io
import re
import json
import time
import base64
import csv
import traceback
import threading
import sys
import requests
import smtplib
import tempfile
import queue
import socket 
import uuid

from email.mime.text import MIMEText
from email.mime.multipart import MIMEMultipart
from email.mime.image import MIMEImage
from requests.auth import HTTPDigestAuth
from datetime import datetime
from typing import List, Tuple, Dict, FrozenSet, Optional
from concurrent.futures import ThreadPoolExecutor
from cryptography.fernet import Fernet

# =========================
# ALERT COOLDOWN CONTROL
# =========================

ALERT_COOLDOWN = 3   # seconds

last_alert_time = {}

# DATABASE LOGGER
# =========================
# Ensure DB_logger.py is in the same directory
try:
    from DB_logger import (
        init_db,
        start_db_worker,
        log_event,
        shutdown_db
    )
except ImportError:
    print("CRITICAL: DB_logger.py not found. Logging disabled.")
    def init_db(): pass
    def start_db_worker(): pass
    def log_event(**kwargs): pass
    def shutdown_db(): pass

import cv2
import numpy as np
from PIL import Image

# =========================
# AUDIO / GTTS SETUP
# =========================
try:
    from gtts import gTTS
    import pygame
    import os

    os.environ["SDL_AUDIODRIVER"] = "alsa"

    AUDIO_AVAILABLE = True
    pygame.mixer.init(frequency=22050, size=-16, channels=1, buffer=4096)
except ImportError:
    AUDIO_AVAILABLE = False
    print("CRITICAL: gTTS or pygame not installed. Audio alerts will be disabled.")

audio_queue = queue.Queue()

# ==========================================
# GLOBAL EVENTS FOR CAMERA COMMUNICATION
# ==========================================
rotation_event = threading.Event()
time_lock = threading.Lock() 
# ==========================================
# PTZ ROTATION GLOBAL STATE
# ==========================================
global_target_preset = 1
last_seen_target_time = 0

YOLO_AVAILABLE = True
try:
    from ultralytics import YOLO
    import torch
except Exception:
    YOLO_AVAILABLE = False
    print("CRITICAL: Ultralytics YOLO not installed.")

SENDER_EMAIL = "mibotventures10@gmail.com"
SENDER_PASSWORD = "nqlx jurd dzty bwqe" 
RECIPIENT_EMAIL = "mibotcv@gmail.com"
EMAIL_ENABLED = True

# ==========================================
# ROBOT API CONTROLLER (NEW INTEGRATION)
# ==========================================
class RobotController:

    def __init__(self, broadcast_ip="10.208.44.44", port=5000):
        self.broadcast_ip = broadcast_ip
        self.port = port

        self.sock = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
        self.sock.setsockopt(socket.SOL_SOCKET, socket.SO_BROADCAST, 1)

        self.bot_stopped = False
        self.last_violation_time = time.time()

        self.lock = threading.Lock()

        self.running = True
        self.thread = threading.Thread(target=self._monitor_loop, daemon=True)
        self.thread.start()

        print(f"[Robot API] Broadcast controller ready → {broadcast_ip}:{port}")

    def send_command(self, command):
        def task():
            try:
                for _ in range(9):
                    self.sock.sendto(command.encode(), (self.broadcast_ip, self.port))
                    time.sleep(0.05)
                print(f"[Robot API] Sent command → {command}")
            except Exception as e:
                print(f"[Robot API] Error sending command: {e}")
        threading.Thread(target=task, daemon=True).start()

    def report_violation(self):
        with self.lock:
            self.last_violation_time = time.time()
            if not self.bot_stopped:
                print("🛑 SAFETY VIOLATION → STOP ROBOT")
                self.send_command("stop")
                self.bot_stopped = True

    def _monitor_loop(self):
        while self.running:
            time.sleep(1)
            with self.lock:
                if self.bot_stopped:
                    if time.time() - self.last_violation_time >= 3.0:
                        print("▶ AREA CLEAR → RESUME ROBOT")
                        self.send_command("resume")
                        self.bot_stopped = False

    def shutdown(self):
        self.running = False
        self.sock.close()

global_robot_controller = RobotController(
    broadcast_ip="10.208.44.44",
    port=5000
)

# -------------------------
# CONFIG: DAHUA CAMERAS
# -------------------------
CAMERA_CONFIG_1 = {
    "NAME": "Camera 1 (PTZ)",
    "DAHUA_IP": "192.168.1.109", 
    "DAHUA_USERNAME": "admin",
    "DAHUA_PASSWORD": "dahuamiboT",
    "DAHUA_RTSP_PORT": 554,
    "DAHUA_HTTP_PORT": 80,
    "ROLE": "PTZ",
    "USE_VLM": True
}

CAMERA_CONFIG_2 = {
    "NAME": "Camera 2 (Bullet)",
    "DAHUA_IP": "192.168.1.108", 
    "DAHUA_USERNAME": "admin",
    "DAHUA_PASSWORD": "dahuamiboT2",
    "DAHUA_RTSP_PORT": 554,
    "DAHUA_HTTP_PORT": 80,
    "ROLE": "BULLET",
    "USE_VLM": True
}

CAMERA_CONFIG_3 = {
    "NAME": "Camera 3 (Bullet)",
    "DAHUA_IP": "192.168.1.107", 
    "DAHUA_USERNAME": "admin",
    "DAHUA_PASSWORD": "dahuamiboT3",
    "DAHUA_RTSP_PORT": 554,
    "DAHUA_HTTP_PORT": 80,
    "ROLE": "BULLET",
    "USE_VLM": True
}

CAMERA_CONFIG_4 = {
    "NAME": "Camera 4 (Bullet)",
    "DAHUA_IP": "192.168.1.106", 
    "DAHUA_USERNAME": "admin",
    "DAHUA_PASSWORD": "dahuamiboT4",
    "DAHUA_RTSP_PORT": 554,
    "DAHUA_HTTP_PORT": 80,
    "ROLE": "BULLET",
    "USE_VLM": True
}

ALL_CAMERA_CONFIGS = [CAMERA_CONFIG_1, CAMERA_CONFIG_2, CAMERA_CONFIG_3, CAMERA_CONFIG_4]

for config in ALL_CAMERA_CONFIGS:
    config["RTSP_URL"] = f"rtsp://{config['DAHUA_USERNAME']}:{config['DAHUA_PASSWORD']}@{config['DAHUA_IP']}:{config['DAHUA_RTSP_PORT']}/cam/realmonitor?channel=1&subtype=0"

# -------------------------
# GLOBAL CONFIG (YOLO & API)
# -------------------------
YOLO_MODEL_PATH = r"/home/nvidia/Downloads/L&T-weights.pt"

THEME_PATHS = {
    "Work_at_Height": "/home/nvidia/Documents/L&T Project/Tested output/Realtime tested/Demo/Work_at_Height",
    "General_Work_Areas": "/home/nvidia/Documents/L&T Project/Tested output/Realtime tested/Demo/General_Work_Areas",
    "Tunnels": "/home/nvidia/Documents/L&T Project/Tested output/Realtime tested/Demo/Tunnels",
    "Hot_Work_and_Fire": "/home/nvidia/Documents/L&T Project/Tested output/Realtime tested/Demo/Hot_Work_and_Fire",
    "Working_with_Electricity": "/home/nvidia/Documents/L&T Project/Tested output/Realtime tested/Demo/Working_with_Electricity",
    "Excavation": "/home/nvidia/Documents/L&T Project/Tested output/Realtime tested/Demo/Excavation",
    "Vehicles_Plant_and_Equipment": "/home/nvidia/Documents/L&T Project/Tested output/Realtime tested/Demo/Vehicles_Plant_and_Equipment",
    "Cranes_and_Lifting": "/home/nvidia/Documents/L&T Project/Tested output/Realtime tested/Demo/Cranes_and_Lifting",
    "Temporary_Works_Formwork": "/home/nvidia/Documents/L&T Project/Tested output/Realtime tested/Demo/Temporary_Works_Formwork",
    "Environment": "/home/nvidia/Documents/L&T Project/Tested output/Realtime tested/Demo/Environment",
    "Hygiene_and_Welfare": "/home/nvidia/Documents/L&T Project/Tested output/Realtime tested/Demo/Hygiene_and_Welfare",
    "Occupational_Health": "/home/nvidia/Documents/L&T Project/Tested output/Realtime tested/Demo/Occupational_Health",
    "PPE": "/home/nvidia/Documents/L&T Project/Tested output/Realtime tested/Demo/PPE",
    "Unclassified":"/home/nvidia/Documents/L&T Project/Tested output/Realtime tested/Demo/Unclassified"
}

CATEGORY_PATHS = {
    "Safety": "/home/nvidia/Documents/L&T Project/Evidence/Safety",
    "Environment": "/home/nvidia/Documents/L&T Project/Evidence/Environment",
    "Hygiene_and_Welfare": "/home/nvidia/Documents/L&T Project/Evidence/Hygiene_Welfare",
    "Occupational_Health": "/home/nvidia/Documents/L&T Project/Evidence/Occupational_Health",
    "Unclassified": "/home/nvidia/Documents/L&T Project/Evidence/Unclassified"
}

# ==========================================
# MASTER UC REGISTRY (For Backend API)
# ==========================================
UC_REGISTRY = {
    "UC43": {"category": "Environment", "activity": "Chipping / Breaking"},
    "UC42": {"category": "Environment", "activity": "Fuel Handling"},
    "UC41": {"category": "Environment", "activity": "Site Cleanliness"},
    "UC40": {"category": "Environment", "activity": "Waste Handling"},
    "UC39": {"category": "Environment", "activity": "Water Discharge"},
    "UC48": {"category": "Hygiene & Welfare", "activity": "Food Preparation Area"},
    "UC50": {"category": "Hygiene & Welfare", "activity": "Rest Area / Site Office"},
    "UC49": {"category": "Hygiene & Welfare", "activity": "Welfare Area"},
    "UC45": {"category": "Occupational Health & Well-being", "activity": "Grinding / Chipping"},
    "UC46": {"category": "Occupational Health & Well-being", "activity": "Material Handling"},
    "UC44": {"category": "Occupational Health & Well-being", "activity": "Tunnel Work"},
    "UC47": {"category": "Safety", "activity": "Active Work Zone"},
    "UC23": {"category": "Safety", "activity": "Cable Routing"},
    "UC25": {"category": "Safety", "activity": "Electrical Maintenance"},
    "UC24": {"category": "Safety", "activity": "Electrical Panel Work"},
    "UC13": {"category": "Safety", "activity": "Electrical Usage"},
    "UC17": {"category": "Safety", "activity": "Electrical Work"},
    "UC16": {"category": "Safety", "activity": "Cylinder Storage"},
    "UC20": {"category": "Safety", "activity": "Gas Handling"},
    "UC35": {"category": "Safety", "activity": "Equipment Cabin"},
    "UC30": {"category": "Safety", "activity": "Equipment Operation"},
    "UC14": {"category": "Safety", "activity": "Equipment Operation"},
    "UC26": {"category": "Safety", "activity": "Excavation Access"},
    "UC28": {"category": "Safety", "activity": "Excavation Work"},
    "UC27": {"category": "Safety", "activity": "Excavation Work"},
    "UC29": {"category": "Safety", "activity": "Excavation Work"},
    "UC36": {"category": "Safety", "activity": "Formwork Platform"},
    "UC34": {"category": "Safety", "activity": "Formwork Platform"},
    "UC37": {"category": "Safety", "activity": "Formwork Work"},
    "UC22": {"category": "Safety", "activity": "Hot Work Zone"},
    "UC21": {"category": "Safety", "activity": "Welding / Cutting"},
    "UC19": {"category": "Safety", "activity": "Welding / Grinding"},
    "UC33": {"category": "Safety", "activity": "Lifting Operation"},
    "UC32": {"category": "Safety", "activity": "Lifting Operation"},
    "UC31": {"category": "Safety", "activity": "Machine Operation"},
    "UC38": {"category": "Safety", "activity": "Scaffold Use"},
    "UC4":  {"category": "Safety", "activity": "Scaffolding Work"},
    "UC11": {"category": "Safety", "activity": "Site Movement"},
    "UC12": {"category": "Safety", "activity": "Site Work"},
    "UC18": {"category": "Safety", "activity": "Tunnel Access"},
    "UC15": {"category": "Safety", "activity": "Tunnel Operations"},
    "UC6": {"category": "Safety", "activity": "Using Access Equipment"},
    "UC9": {"category": "Safety", "activity": "Using Access Equipment"},
    "UC7": {"category": "Safety", "activity": "Using Access Equipment"},
    "UC2": {"category": "Safety", "activity": "Working at Elevation"},
    "UC3": {"category": "Safety", "activity": "Working at Elevation"},
    "UC10": {"category": "Safety", "activity": "Working at Elevation"},
    "UC1": {"category": "Safety", "activity": "Working at Elevation"},
    "UC8": {"category": "Safety", "activity": "Working at Elevation"},
    "UC5": {"category": "Safety", "activity": "Working at Elevation"},
}

def resolve_uc_metadata(uc_code):
    return UC_REGISTRY.get(
        uc_code,
        {"category": "Unclassified", "activity": "Unknown"}
    )

# ==========================================
# BACKEND API COMMUNICATION
# ==========================================
def encrypt_image(img_path, key):
    fernet = Fernet(key)
    with open(img_path, "rb") as f:
        return fernet.encrypt(f.read())

def send_to_backend(img_path, uc_code, reason, camera_name):
    try:
        base_url = "https://api.qairosolution.com"
        endpoint = f"{base_url}/api/anomalies"

        client_key = "anomaly_service_prod_8f2b7a91c4e5d6f3"
        key = b'odSTESOhsW6L5fZQBzSm3G49LKUeJjl_VVduif_jRt0='

        record_id = str(uuid.uuid4())
        meta = resolve_uc_metadata(uc_code)

        data_list = [{
            "id": record_id,
            "project_id": "Test-Safety",
            "observation_type": meta["category"],
            "activity": meta["activity"],
            "observation_date": datetime.now().strftime("%Y-%m-%d"),
            "description": reason
        }]

        encrypted_image = encrypt_image(img_path, key)
        buffer = io.BytesIO(encrypted_image)
        buffer.seek(0)

        files = {
            f"image_{record_id}": (
                f"{record_id}.jpg",
                buffer,
                "application/octet-stream"
            )
        }

        headers = {
            "Authorization": f"Bearer {client_key}"
        }

        response = requests.post(
            endpoint,
            data={"data": json.dumps(data_list)},
            files=files,
            headers=headers,
            timeout=15
        )

        print(f"[API] Data sent. Status: {response.status_code}")
    except Exception as e:
        print(f"❌ Error sending to backend: {e}")

# ==========================================
# VLM (OLLAMA/QWEN) CONFIGURATION
# ==========================================
OLLAMA_CHAT_URL = "http://localhost:11434/api/chat"
OLLAMA_MODEL = "qwen3-vl:4b" 
VLM_WORKERS = 2            
MAX_PENDING_VLM = 4        

SAFETY_USE_CASES: Dict[int, Tuple[str, str]] = {
    1:  ("Work at Height PPE",
         "Detect workers at height not wearing full-body safety harnesses."),
    2:  ("Work at Height PPE",
         "Detect workers at height with harnesses not anchored to certified anchor points."),
    3:  ("Edge Protection",
         "Detect missing or damaged edge protection (handrails / toe boards) at elevated platforms."),
    4:  ("Scaffolding",
         "Detect missing or damaged edge protection, unsecured scaffolding, or red-tagged scaffold in use."),
    5:  ("Permits & Tags",
         "Detect work at height conducted without valid work permits or without red/green tags on access equipment."),
    6:  ("Access Equipment",
         "Detect improper or non-standard access (unsecured ladders, missing rungs, non-standard rails)."),
    7:  ("Access Equipment",
         "Detect unsafe use of access equipment (e.g., paint drum boom lift, workers on telehandler buckets)."),
    8:  ("Fall Protection",
         "Detect absence of safety nets or catch platforms below high-risk work zones."),
    9:  ("Fall Protection",
         "Detect damaged or unstable access ladders (e.g., missing rungs, inverted installation)."),
    10: ("Fall Protection",
         "Detect workers performing tasks at elevation without safety harness or not anchoring lanyard."),
    11: ("Site Housekeeping",
         "Detect poor housekeeping: scrap rebar, membrane offcuts, plywood waste, or debris obstructing walkways."),
    13: ("Electrical Cable Exposure",
         "Detect electrical cables lying exposed on ground, near water, or without protection."),
    14: ("Fuel / Oil Leak",
         "Detect oil/fuel leaks from plant equipment without containment or spill control."),
    15: ("Tunnel Waste Accumulation",
         "Detect accumulation of construction waste (soil bags, membrane scraps, rebars) inside tunnel segments."),
    16: ("Tunnel Cylinder Storage",
         "Detect gas cylinders stored without trolleys or lying on ground inside tunnels."),
    17: ("Tunnel Housekeeping",
         "Detect poor housekeeping near live electrical panels or welding machines inside tunnels."),
    18: ("Tunnel Access Hazard",
         "Detect open or unbarricaded pits, floor openings, or shafts within tunnel access routes."),
    19: ("Hot Work Fire Safety",
         "Detect hot work (welding/grinding) conducted without fire extinguishers or fire blankets nearby."),
    20: ("Cylinder Storage Safety",
         "Detect oxygen/acetylene cylinders stored without trolleys, not secured, or exposed to sunlight."),
    21: ("Hot Work PPE",
         "Detect welders or cutters not wearing job-specific PPE (face shield, apron, fire-resistant gloves)."),
    22: ("Hot Work Combustibles",
         "Detect combustible materials (wood, oil rags, membrane scraps) stored near active hot work zones."),
    23: ("Cable Damage / Water Exposure",
         "Detect electrical cables submerged in water or routed through sharp edges without protection."),
    24: ("Insulating Mat Absence",
         "Detect absence of rubber insulating mats in front of electrical panels (PDBs, SDBs)."),
    25: ("Distribution Board Exposure",
         "Detect exposed live parts in distribution boards (missing covers, damaged enclosures)."),
    26: ("Excavation Ladder",
         "Detect substandard or damaged ladders used for access into deep excavations."),
    27: ("Excavation Barricade",
         "Detect unbarricaded or unguarded excavation pits, trenches, or manholes."),
    28: ("Excavation Worker Protection",
         "Detect workers in excavation zones without hard barricades or overhead protection."),
    29: ("Excavation Dewatering",
         "Detect water stagnation or lack of dewatering in active excavation pits."),
    30: ("Equipment Inspection Tags",
         "Detect missing or expired inspection tags (green/red) on mobile or lifting equipment."),
    32: ("Lifting Near Live Electrical",
         "Detect lifting near live electrical lines without safe clearance or insulation."),
    33: ("Worker Under Suspended Load",
         "Detect workers under suspended loads or within crane swing radius without exclusion zones."),
    34: ("Formwork Housekeeping",
         "Detect poor housekeeping: loose rebars, cut pieces, or debris on formwork access platforms."),
    35: ("Equipment Cabin Housekeeping",
         "Detect poor housekeeping inside or around equipment cabins (e.g., combustibles in mixers)."),
    36: ("Height Formwork",
         "Detect missing edge protection or toe boards on formwork platforms."),
    37: ("Height Formwork",
         "Detect workers on formwork platforms without safety harnesses."),
    38: ("Scaffolding",
         "Detect scaffolding without valid inspection tags or with missing couplers/pins."),
    39: ("Curing Water Discharge",
         "Detect water stagnation or chemical-laden curing water discharged into public drains."),
    40: ("Waste Segregation",
         "Detect improper segregation of waste at source (e.g., mixed hazardous and general waste)."),
    41: ("C&D Waste Accumulation",
         "Detect C&D waste or plastic litter accumulated at site (e.g., membrane scraps, concrete debris)."),
    42: ("Fuel / Oil Spill",
         "Detect oil/fuel spills on ground without secondary containment."),
    43: ("Dust Suppression",
         "Detect dust clouds from chipping/breaking work without suppression measures."),
    44: ("High Exposure Zone",
         "Detect prolonged worker presence in high-exposure zones (e.g., tunnels with dust, fumes, noise)."),
    45: ("Respiratory Protection",
         "Detect workers performing dusty tasks (e.g., chipping, grinding) without respiratory protection."),
    46: ("Cut-Resistant Gloves",
         "Detect workers exposed to sharp materials (e.g., membrane cuts) without cut-resistant gloves."),
    47: ("General PPE",
         "Detect workers not wearing helmet, hi-vis jacket, or safety shoes in active work zones."),
    48: ("Food Area Housekeeping",
         "Detect poor housekeeping in food preparation or rest areas (e.g., scattered waste, pests)."),
    49: ("Welfare Sanitation",
         "Detect poor sanitation or overflowing dustbins in welfare areas (e.g., labour colony, site offices)."),
    50: ("Welfare Water Leakage",
         "Detect water leakage or unhygienic conditions in the site office or rest zones."),
}

_RESERVED_UC_NUMBERS: FrozenSet[int] = frozenset({12, 31})

UC_KEYWORD_MAP: List[Tuple[List[str], int]] = [
    (["no harness","without harness","not wearing harness","harness absent","harness not worn",
      "missing harness","no full-body harness","no safety harness","worker without harness",
      "worker no harness","working at height no harness","height worker no harness",
      "elevated worker no harness","worker elevated no harness","harness missing worker",
      "no harness worker height","worker at height no harness","harness not worn height"], 1),
    (["harness not anchored","unanchored harness","lanyard not clipped","lanyard not connected",
      "harness disconnected","not anchored harness","lanyard unclipped","harness anchor missing",
      "no anchor point harness","harness not connected anchor","lanyard detached","harness free lanyard",
      "harness not secured anchor","worker harness not anchored"], 2),
    (["missing guardrail","no guardrail","guardrail absent","missing handrail","no handrail",
      "handrail absent","missing toe board","no toeboard","toeboard absent",
      "edge protection missing","no edge protection","missing edge protection","damaged handrail",
      "broken handrail","missing railing","no railing","edge unprotected elevated",
      "elevated platform no guardrail","platform missing handrail","no edge guard elevated",
      "elevated edge no protection"], 3),
    (["missing guardrail scaffold","no guardrail scaffold","guardrail absent scaffold",
      "no handrail scaffold","handrail absent scaffold","red-tagged scaffold","red tagged scaffold",
      "scaffold red tag in use","unsecured scaffold","damaged scaffold edge","missing scaffold edge",
      "scaffold in use red tag","scaffold edge missing","scaffold no guardrail",
      "scaffold handrail missing","scaffold unsecured","scaffold damaged edge"], 4),
    (["no permit height","without permit height","missing permit height","no work permit height",
      "red tag access","green tag access","no access tag height","permit absent height",
      "work permit missing height","height permit missing","access equipment no tag permit",
      "no permit access equipment","work at height no permit","height work no permit",
      "missing work at height permit"], 5),
    (["unsecured ladder","ladder not secured","missing rungs","no rungs","non-standard ladder",
      "ladder improper","ladder leaning","ladder not tied","ladder not fixed",
      "ladder non-standard rails","ladder missing rungs access","improper ladder access",
      "ladder not standard","ladder unsecured access","ladder non-standard","ladder improper access",
      "non standard ladder access","ladder leaning unsecured","ladder no tie"], 6),
    (["paint drum","telehandler bucket","boom lift misuse","unsafe access","improper access equipment",
      "worker telehandler","worker on telehandler","worker paint drum","drum as platform",
      "telehandler as lift","misuse boom lift","worker on drum","standing on drum",
      "drum improvised platform"], 7),
    (["no safety net","missing safety net","safety net absent","no catch platform",
      "catch platform missing","safety net missing","no net below","no fall net",
      "safety net not installed","fall net absent","catch net missing","no protection net below",
      "fall arrest net missing","safety net not present"], 8),
    (["damaged ladder","broken ladder","inverted ladder","unstable ladder","ladder missing rungs",
      "ladder damaged","ladder broken rung","ladder inverted installation","ladder unstable",
      "ladder defective","ladder rung missing","ladder broken","ladder inverted",
      "damaged access ladder","broken access ladder","unstable access ladder"], 9),
    (["working at height without harness","no lanyard","lanyard absent","not anchoring lanyard",
      "no fall protection","elevation no harness","height without harness","worker elevation no harness",
      "worker no fall protection","working elevated no harness","no lanyard attached",
      "lanyard not attached","lanyard not secured","fall protection absent","no fall arrest",
      "fall arrest absent"], 10),
    (["poor housekeeping","scrap rebar","membrane offcuts","plywood waste",
      "debris obstructing walkway","debris blocking walkway","walkway blocked","walkway obstructed",
      "cluttered walkway","waste on floor","litter walkway","rebar on ground",
      "construction debris walkway","blocked pathway","materials on walkway","waste on pathway",
      "obstructed path","scattered materials walkway","offcuts blocking","plywood blocking",
      "construction litter walkway","site housekeeping poor","work area cluttered",
      "materials not stored","site debris"], 11),
    (["electrical cable lying","cable lying on ground","cable exposed ground","exposed cable",
      "cable near water","cable without protection","electrical cable ground","unprotected cable",
      "cable lying exposed","trailing cable ground","cable no tray","cable without conduit",
      "wire lying ground","cable unprotected ground","electrical wire ground","cable not protected",
      "cable dragging ground","cable lying floor","cable without sleeve","bare cable ground",
      "power cable ground","electrical cable unprotected","cable exposed site"], 13),
    (["oil leak","fuel leak","fuel leaking","oil leaking","oil spill equipment","fuel spill equipment",
      "plant leak","equipment fuel leak","no spill control","no containment fuel","no containment oil",
      "hydraulic leak","diesel leak","leaking plant","fuel without containment","oil without containment",
      "machinery leaking oil","machinery leaking fuel","fuel dripping","oil dripping equipment",
      "engine oil leak","hydraulic fluid leak","plant equipment oil","plant equipment fuel",
      "containment missing fuel","no drip tray","drip tray absent","fuel containment missing"], 14),
    (["tunnel waste","waste in tunnel","debris in tunnel","tunnel debris","soil bags tunnel",
      "membrane scraps tunnel","rebars tunnel","construction waste tunnel","accumulation tunnel",
      "clutter in tunnel","material in tunnel","tunnel segment waste","waste accumulated tunnel",
      "tunnel construction debris","tunnel litter","soil waste tunnel","bags inside tunnel",
      "waste inside tunnel","tunnel blocked debris","debris accumulated tunnel","scrap inside tunnel"], 15),
    (["cylinder in tunnel","tunnel cylinder","gas cylinder tunnel","cylinder without trolley tunnel",
      "cylinder on ground tunnel","cylinder lying tunnel","unsecured cylinder tunnel",
      "oxygen cylinder tunnel","acetylene cylinder tunnel","cylinder stored tunnel",
      "cylinder lying on ground tunnel","gas cylinder without trolley","cylinder no trolley tunnel",
      "cylinder lying floor tunnel","cylinder not on trolley tunnel","gas bottle tunnel",
      "cylinder tunnel floor","cylinder ground tunnel","cylinder stored without trolley",
      "lying cylinder tunnel","cylinder lying inside tunnel","stored without trolley tunnel",
      "gas cylinder lying","cylinder without support tunnel","cylinder not secured tunnel",
      "cylinder lying ground inside"], 16),
    (["housekeeping tunnel panel","tunnel near panel","tunnel welding housekeeping",
      "clutter near electrical tunnel","debris near panel tunnel",
      "poor housekeeping tunnel electrical","waste near welding tunnel",
      "live panel tunnel clutter","welding machine tunnel debris","electrical panel tunnel waste",
      "tunnel electrical poor housekeeping","debris electrical panel tunnel",
      "clutter welding machine tunnel","waste near electrical tunnel",
      "poor housekeeping near panel tunnel"], 17),
    (["open pit tunnel","unbarricaded pit","open shaft tunnel","floor opening tunnel",
      "unguarded opening tunnel","shaft unbarricaded","open manhole tunnel","no barricade pit tunnel",
      "unprotected opening tunnel","tunnel shaft open","pit tunnel no barricade","tunnel access open",
      "unguarded shaft tunnel","floor opening unguarded","open floor tunnel","pit unbarricaded tunnel",
      "access route opening","shaft access hazard"], 18),
    (["no fire extinguisher","no fire blanket","welding no extinguisher","grinding no extinguisher",
      "hot work no extinguisher","hot work no fire blanket","welding without fire blanket",
      "no extinguisher nearby","fire blanket missing","extinguisher missing hot work",
      "welding no fire safety","hot work fire safety","no extinguisher welding",
      "grinding fire safety missing","cutting no extinguisher","fire extinguisher absent hot work",
      "welding without extinguisher","hot work without fire protection","no fire protection welding"], 19),
    (["cylinder without trolley","oxygen cylinder no trolley","acetylene no trolley",
      "cylinder exposed sunlight","cylinder on ground","cylinder not secured","cylinder lying down",
      "unsecured cylinder","cylinder no trolley","cylinder in direct sun","cylinder toppled",
      "o2 cylinder no trolley","gas cylinder not secured","cylinder exposed heat","cylinder sunlight",
      "cylinder storage unsafe","cylinder not upright","cylinder without support",
      "unsecured gas bottle","gas bottle no trolley","cylinder lying"], 20),
    (["no face shield welding","welder no shield","cutter no shield","no welding gloves",
      "no apron welding","no fire-resistant clothing","welder no ppe","cutter no ppe",
      "welding without protection","grinding no face shield","hot work no ppe",
      "no fire resistant gloves","welder missing shield","welder no apron","cutter no apron",
      "welding without face shield","hot work job specific ppe","no protective gear welding",
      "welder unprotected face"], 21),
    (["combustible near welding","flammable near hot work","oil rag near welding","wood near welding",
      "membrane scraps near hot work","combustible material hot work","flammable material welding",
      "material near hot work","wood near hot work zone","oil rag hot work","flammable stored hot work",
      "combustible stored welding","wood stored near welding","rags near welding",
      "scraps near hot work","flammable items hot work","combustible adjacent hot work"], 22),
    (["cable in water","submerged cable","cable near sharp edge","cable sharp edge","cable routed sharp",
      "cable water damage","cable without protection water","submerged wire","waterlogged cable",
      "cable draped sharp","cable sharp object","cable submerged water","electrical cable water",
      "cable through sharp edge","cable flooded","cable in puddle","cable immersed",
      "electrical cable sharp"], 23),
    (["no insulating mat","missing rubber mat","no rubber mat panel","insulating mat absent",
      "no mat electrical panel","pdb no mat","sdb no mat","no insulation mat",
      "electrical panel no mat","distribution board no mat","absent rubber mat",
      "rubber mat missing panel","no anti-static mat","no rubber mat front panel","mat absent pdb",
      "insulating mat missing","no dielectric mat","panel no rubber mat","front of panel no mat",
      "rubber insulating mat missing"], 24),
    (["exposed live parts","distribution board open","missing panel cover","damaged enclosure",
      "live parts visible","panel cover missing","distribution board damaged","exposed busbar",
      "live conductor exposed","panel enclosure damaged","open distribution board","pdb open",
      "sdb cover missing","live parts distribution board","exposed wiring panel",
      "electrical panel open","db cover missing","distribution board uncovered",
      "live parts exposed panel","open panel live","missing cover distribution board"], 25),
    (["damaged ladder excavation","substandard ladder","ladder excavation damaged",
      "broken ladder excavation","ladder deep excavation","unsafe ladder excavation",
      "ladder missing rung excavation","non-standard ladder excavation","defective ladder trench",
      "substandard ladder access","broken rung ladder","ladder not standard excavation",
      "excavation access ladder damaged","unsafe ladder trench","ladder trench defective"], 26),
    (["unbarricaded excavation","unguarded excavation","no barricade trench","excavation no barrier",
      "open trench","unguarded trench","no barricade excavation","trench unguarded",
      "unprotected excavation","manhole unbarricaded","pit unguarded","excavation no fence",
      "trench no barricade","open pit no guard","manhole open unguarded","excavation open",
      "no guard trench","trench unprotected","excavation barricade missing","pit no barricade",
      "trench open"], 27),
    (["worker excavation no barricade","worker trench no protection",
      "excavation no overhead protection","worker in excavation no barrier",
      "trench worker unprotected","excavation zone no barricade","no hard barricade excavation",
      "worker excavation zone","worker inside trench no protection","person excavation unprotected",
      "worker excavation no overhead","worker pit no barricade","worker trench no overhead",
      "excavation worker no hard barricade"], 28),
    (["water stagnation excavation","stagnant water trench","waterlogged excavation",
      "no dewatering","dewatering absent","water in excavation","flooding excavation",
      "standing water excavation","trench flooded","lack of dewatering",
      "water accumulated excavation","water pooling trench","excavation flooded",
      "stagnant water pit","water ponding excavation","dewatering missing",
      "water stagnation pit","submerged excavation"], 29),
    (["no inspection tag","missing inspection tag","expired tag","no green tag","no red tag",
      "tag missing equipment","inspection tag absent","no valid tag equipment","equipment no tag",
      "lifting equipment no tag","mobile equipment no tag","inspection tag expired",
      "tag expired equipment","tag absent crane","no tag forklift","missing green tag",
      "missing red tag","equipment tag missing","no colour tag equipment","tag not present equipment"], 30),
    (["lifting near electrical","crane near power line","lift near live wire","hoist near electrical",
      "lifting near live line","crane near live electrical","no clearance electrical lifting",
      "lifting overhead line","no safe clearance lifting","crane near conductor","crane live wire",
      "hoist near power","lifting no clearance electrical","crane near overhead line",
      "lift near cable","lifting near power line"], 32),
    (["worker under load","under suspended load","worker crane swing","inside swing radius",
      "crane swing radius worker","suspended load overhead","no exclusion zone lifting",
      "worker under crane","load over worker","person under suspended","worker below suspended",
      "person under load","no exclusion zone crane","worker inside swing radius",
      "person crane swing"], 33),
    (["debris formwork","loose rebar formwork","cut pieces formwork","waste formwork platform",
      "housekeeping formwork","clutter formwork","formwork debris","formwork platform waste",
      "poor housekeeping formwork","rebar on formwork","material on formwork",
      "loose rebars formwork","formwork platform clutter","cut rebar formwork","scrap formwork",
      "debris formwork platform","waste on formwork","formwork access debris"], 34),
    (["combustible in cabin","combustible in mixer","mixer combustible","equipment cabin waste",
      "poor housekeeping cabin","clutter equipment cabin","debris in cabin","material in mixer",
      "waste around equipment cabin","housekeeping equipment cabin","combustible around mixer",
      "equipment cabin poor housekeeping","cabin housekeeping poor","combustible inside cabin",
      "waste inside cabin","debris inside cabin","cabin waste","mixer waste",
      "combustible around cabin","waste near mixer","debris near mixer","cabin clutter",
      "equipment cabin debris","mixer clutter","poor cabin housekeeping","combustible stored cabin",
      "waste accumulated cabin","housekeeping inside cabin","inside cabin waste",
      "around equipment cabin combustible","cabin combustible"], 35),
    (["formwork edge protection missing","formwork no edge protection","formwork toe board missing",
      "formwork missing toe board","formwork no toeboard","formwork toeboard absent",
      "formwork edge missing","formwork platform edge missing","formwork platform no guardrail",
      "formwork platform no handrail","formwork no guardrail","formwork no handrail",
      "formwork missing guardrail","formwork missing handrail","edge protection formwork missing",
      "formwork missing edge"], 36),
    (["formwork without harness","formwork no harness","formwork worker no harness",
      "formwork harness absent","worker formwork no harness","formwork worker missing harness",
      "formwork platform no harness","worker on formwork no harness","formwork worker unprotected",
      "harness absent formwork","no harness formwork","formwork worker harness missing"], 37),
    (["no inspection tag scaffold","missing tag scaffold","no tag scaffold",
      "inspection tag absent scaffold","scaffold tag missing","scaffolding tag absent",
      "no valid tag scaffold","scaffold coupler missing","scaffold pin missing","missing coupler",
      "missing pin scaffold","scaffold without tag","scaffold no inspection",
      "scaffolding inspection tag","scaffold no valid tag","scaffold tag absent","no scaffold tag",
      "missing scaffold inspection","scaffold inspection missing"], 38),
    (["curing water drain","chemical water drain","water discharge drain","stagnant curing water",
      "water stagnation drain","curing water stagnation","chemical laden water",
      "water discharged drain","curing water public drain","contaminated curing water",
      "curing water discharged","curing water into drain","water stagnation curing",
      "chemical water discharged","curing water public","discharge curing water drain",
      "water stagnation chemical","chemical curing drain","curing discharge stagnation"], 39),
    (["waste not segregated","mixed waste","hazardous waste mixed","improper segregation",
      "waste segregation missing","general waste mixed hazardous","no waste segregation",
      "mixed construction waste","unsegregated waste","improper waste segregation",
      "waste mixed at source","waste not separated","hazardous general mixed",
      "improper waste source","segregation missing","waste segregation improper",
      "mixed hazardous general","waste not properly segregated","no segregation waste",
      "waste improperly segregated","general waste hazardous mixed","waste at source mixed",
      "hazardous mixed general waste","segregation of waste improper","improper segregation source",
      "mixed waste bins","waste bins mixed","hazardous waste not separated","no separate bins",
      "bins not segregated","waste segregation absent"], 40),
    (["cd waste","construction waste accumulated","plastic litter site","membrane scraps accumulated",
      "concrete debris site","construction litter","debris accumulated","waste accumulated site",
      "c&d waste","construction rubble","construction debris accumulated",
      "plastic litter accumulated","cd waste accumulated","building debris site",
      "concrete waste site","rubble accumulated","construction material accumulated",
      "c and d waste"], 41),
    (["fuel spill ground","oil spill ground","fuel on ground","oil on ground",
      "no secondary containment","spill no containment","diesel spill","fuel puddle","oil puddle",
      "hydraulic oil spill","oil spill without containment","fuel spill without containment",
      "oil secondary containment","fuel secondary containment",
      "oil on ground without containment","fuel on ground without containment",
      "spill containment absent","secondary containment missing","oil spilled ground",
      "fuel spilled ground","diesel on ground","diesel spill containment","hydraulic fluid ground",
      "oil puddle ground","fuel puddle ground","spill no secondary","no bund fuel","no bund oil",
      "oil without bund","fuel without bund","spill containment missing"], 42),
    (["dust cloud","no dust suppression","chipping dust","breaking dust","dust without suppression",
      "dry chipping","dust suppression missing","grinding dust cloud","no water suppression",
      "dust visible chipping","dust cloud chipping","dust cloud grinding","no dust control",
      "dust chipping no suppression","breaking work dust cloud","dust suppression absent",
      "visible dust cloud","dust breaking"], 43),
    (["prolonged worker tunnel","high exposure zone","worker dust exposure","tunnel fume exposure",
      "worker fume zone","prolonged dust exposure","worker high noise zone",
      "extended tunnel exposure","worker exposed fumes prolonged","worker prolonged exposure tunnel",
      "worker long duration tunnel","high exposure dust tunnel","prolonged fume exposure",
      "worker noise zone prolonged"], 44),
    (["no mask chipping","no mask grinding","no respiratory protection","no rpe dusty task",
      "dusty task no mask","grinding no mask","chipping no mask","no dust mask","no respirator",
      "worker no mask dusty","no n95","no half-face mask","respiratory protection missing",
      "worker no respirator","no mask dusty","worker without mask dusty",
      "chipping worker no mask","grinding worker no mask"], 45),
    (["no cut-resistant gloves","membrane cut no gloves","sharp material no gloves",
      "worker no cut gloves","membrane handling no gloves","cut resistant gloves missing",
      "no gloves sharp material","worker exposed sharp no gloves","sharp edge no gloves",
      "cut gloves absent","no gloves membrane","sharp material worker no gloves",
      "handling sharp without gloves","cut resistant absent"], 46),
    (["no helmet","no hard hat","missing helmet","no hi-vis","no high vis","no high visibility",
      "hi-vis missing","no safety shoes","no safety boots","safety shoes missing",
      "no ppe active zone","worker no helmet","worker no hi-vis","worker no safety shoes",
      "worker without ppe","missing ppe active zone","helmet absent","hi-vis absent",
      "safety boots absent","no personal protective equipment","ppe not worn","worker ppe missing",
      "hard hat missing","high vis missing","hard hat absent","safety footwear missing"], 47),
    (["food area waste","rest area waste","pest in food area","waste food area",
      "scattered waste food area","food preparation dirty","housekeeping food area",
      "rest area clutter","food area pest","canteen waste","mess room debris",
      "food preparation area dirty","food area poor housekeeping","pests food area",
      "scattered waste rest area","food prep area clutter","rest room waste"], 48),
    (["overflowing dustbin","poor sanitation welfare","dustbin overflow","sanitation welfare area",
      "labour colony sanitation","site office dustbin","welfare area sanitation",
      "poor hygiene welfare","overflowing bin welfare","unsanitary welfare area",
      "dustbin overflowing welfare","bin overflow welfare","sanitation poor welfare",
      "welfare poor sanitation","labour colony hygiene","overflowing bin labour",
      "welfare area dustbin overflow"], 49),
    (["water leakage site office","water leakage rest zone","unhygienic site office",
      "rest zone water leak","leaking water welfare","site office water damage",
      "unhygienic conditions welfare","rest area water leakage","water seepage office",
      "water leakage welfare","water leak site office","unhygienic rest zone",
      "site office leaking water","water damage welfare","rest zone unhygienic",
      "water leak welfare area","leaking welfare facility","site office water leak",
      "rest area leaking water","welfare water damage","water seepage welfare",
      "unhygienic conditions site office","unhygienic welfare","leaking water rest area",
      "water seepage rest zone","rest zone leaking","office water leakage",
      "welfare area water leak","water leakage office rest","unhygienic site facilities",
      "site office unhygienic"], 50),
]

def find_use_case_number(description: str, observation: str = "") -> Optional[int]:
    combined   = f"{description} {observation}".lower().strip()
    desc_lower = description.lower().strip()
    for num, (_, text) in SAFETY_USE_CASES.items():
        t = text.lower().strip()
        if t in desc_lower or desc_lower in t:
            return num
    for keywords, uc_num in UC_KEYWORD_MAP:
        for kw in keywords:
            if kw in combined:
                return uc_num
    STOP = {"the","a","an","is","are","was","were","in","on","at","of","to","and","or",
            "with","for","not","no","by","be","has","have","had","this","that","it","its",
            "their","from","without","working"}
    combined_words = {w for w in combined.split() if w not in STOP}
    best_num, best_score = None, 0
    for num, (_, text) in SAFETY_USE_CASES.items():
        uc_words = {w for w in text.lower().split() if w not in STOP}
        overlap  = len(uc_words & combined_words)
        if overlap > best_score:
            best_score, best_num = overlap, num
    return best_num if best_score >= 3 else None


# ==========================================
# UC DESCRIPTIONS FOR RIBBON DISPLAY
# ==========================================
UC_DESCRIPTIONS = {
    "UC01": "Height_No_Harness",
    "UC02": "Harness_Not_Anchored",
    "UC03": "Missing_Edge_Protection",
    "UC04": "Scaffold_Edge_Protection_or_RedTag",
    "UC05": "Work_At_Height_No_Permit",
    "UC06": "Improper_Access_Ladder",
    "UC07": "Unsafe_Access_Equipment",
    "UC08": "Missing_Safety_Net",
    "UC09": "Damaged_Access_Ladder",
    "UC10": "Lanyard_Not_Anchored",
    "UC11": "Walkway_Debris_Housekeeping",
    "UC12": "Mandatory_PPE_Missing",
    "UC13": "Electrical_Cable_Exposed",
    "UC14": "Equipment_Oil_Leak",
    "UC15": "Tunnel_Waste_Accumulation",
    "UC16": "Gas_Cylinder_Unsafe_Tunnel",
    "UC17": "Electrical_Area_Housekeeping",
    "UC18": "Tunnel_Open_Pit",
    "UC19": "Hot_Work_No_Fire_Extinguisher",
    "UC20": "Cylinder_Stored_Improperly",
    "UC21": "Welder_PPE_Missing",
    "UC22": "Combustibles_Near_Hot_Work",
    "UC23": "Electrical_Cable_Near_Water",
    "UC24": "Missing_Insulation_Mat",
    "UC25": "Exposed_Live_Electrical_Parts",
    "UC26": "Unsafe_Excavation_Ladder",
    "UC27": "Unguarded_Excavation_Pit",
    "UC28": "Worker_In_Excavation_No_Barricade",
    "UC29": "Excavation_Water_Stagnation",
    "UC30": "Equipment_Tag_Missing",
    "UC31": "Operator_PPE_Missing",
    "UC32": "Lifting_Near_Power_Line",
    "UC33": "Worker_Under_Suspended_Load",
    "UC34": "Formwork_Debris",
    "UC35": "Combustibles_In_Equipment_Cabin",
    "UC36": "Formwork_Edge_Protection_Missing",
    "UC37": "Formwork_Worker_No_Harness",
    "UC38": "Scaffolding_Tag_Missing",
    "UC39": "Chemical_Water_Discharge",
    "UC40": "Improper_Waste_Segregation",
    "UC41": "Construction_Waste_Accumulation",
    "UC42": "Oil_Spill_No_Containment",
    "UC43": "Dust_No_Suppression",
    "UC44": "Worker_High_Exposure_Zone",
    "UC45": "Dust_Task_No_Mask",
    "UC46": "Sharp_Material_No_Gloves",
    "UC47": "Active_Zone_PPE_Missing",
    "UC48": "Food_Area_Housekeeping",
    "UC49": "Overflowing_Dustbins",
    "UC50": "Water_Leakage_Office",
}


def normalize_uc_key(raw_code: str) -> str:
    """Convert any UC code format (UC1, UC-1, UC01, UC-01) → UC01 for dict lookup."""
    digits = "".join(filter(str.isdigit, raw_code))
    return f"UC{digits.zfill(2)}" if digits else raw_code


def draw_top_ribbon(frame: np.ndarray, hazard_entries: list) -> np.ndarray:
    """
    Draw a coloured ribbon at the top of the frame listing every unique
    UC code + description detected this frame.

    hazard_entries: list of (uc_code, reason, bbox_or_None)
    Returns the modified frame (in-place + returned).
    """
    if not hazard_entries:
        return frame

    # Collect unique UC labels
    seen, labels = set(), []
    for entry in hazard_entries:
        raw_code = entry[0]                         # e.g. "UC1", "UC-01"
        uc_key   = normalize_uc_key(raw_code)        # → "UC01"
        desc     = UC_DESCRIPTIONS.get(uc_key, "Unknown_Hazard")
        label    = f"{uc_key}  {desc}"
        if label not in seen:
            seen.add(label)
            labels.append(label)

    # Layout constants
    FONT         = cv2.FONT_HERSHEY_SIMPLEX
    FONT_SCALE   = 0.58
    THICKNESS    = 1
    LINE_AA      = cv2.LINE_AA
    PAD_Y        = 8           # top/bottom padding inside ribbon
    LINE_H       = 26          # height per hazard row
    RIBBON_BG    = (30, 30, 30)    # very dark grey background
    ACCENT_COLOR = (0, 0, 210)     # dark red left stripe + bottom line
    TEXT_COLOR   = (255, 255, 255)
    STRIPE_W     = 6

    img_h, img_w = frame.shape[:2]
    ribbon_h     = PAD_Y * 2 + LINE_H * len(labels)

    # Semi-transparent dark background
    overlay = frame.copy()
    cv2.rectangle(overlay, (0, 0), (img_w, ribbon_h), RIBBON_BG, -1)
    cv2.addWeighted(overlay, 0.82, frame, 0.18, 0, frame)

    # Left accent stripe
    cv2.rectangle(frame, (0, 0), (STRIPE_W, ribbon_h), ACCENT_COLOR, -1)

    # Write each UC label
    for i, label in enumerate(labels):
        text_y = PAD_Y + i * LINE_H + LINE_H - 6
        cv2.putText(frame, label,
                    (STRIPE_W + 8, text_y),
                    FONT, FONT_SCALE, TEXT_COLOR, THICKNESS, LINE_AA)

    # Thin separator line at ribbon bottom
    cv2.line(frame, (0, ribbon_h), (img_w, ribbon_h), ACCENT_COLOR, 2)

    return frame


# ─── VLM Prompt Builders ─────────────────────────────────────────────────────
def build_system_prompt() -> str:
    uc_lines = "\n".join(
        f"UC-{num:02d}|{cat}|{desc[:90]}"
        for num, (cat, desc) in SAFETY_USE_CASES.items()
    )
    return f"""You are a construction-site safety inspector. Analyze worksite images and return JSON only.

## Registered Hazard Use Cases
{uc_lines}

## RESERVED UC NUMBERS — NEVER USE
UC-12 and UC-31 are RESERVED. Do not assign any hazard to these numbers.
Only assign use_case_number = 0 for hazards that truly do not match ANY registered UC.

## Key Detection Rules — LITERAL MATCHING REQUIRED
Each use case has a STRICT definition. Match the EXACT TYPE of hazard — no analogies.

UC-01: Worker VISIBLY at height NOT wearing full-body harness. (not UC-02 if unanchored; not UC-37 for formwork)
UC-02: Worker at height wearing harness but lanyard NOT clipped to anchor. (not UC-01 if no harness at all)
UC-03: Elevated platform (not formwork/scaffolding) missing handrails/guardrails/toe boards.
UC-04: Scaffolding with missing/damaged edge OR red-tagged scaffold in use OR unsecured scaffold.
UC-05: Work at height with no visible permit OR access equipment has no red/green tag.
UC-06: Ladder for site access is unsecured / missing rungs / non-standard. (not UC-26 for excavation ladders)
UC-07: Workers on paint drum as platform / standing in telehandler bucket / misusing boom lift.
UC-08: Workers in high-risk zone at height with NO safety nets or catch platforms below.
UC-09: Access ladder at height has missing rungs / inverted / structurally unstable. (not UC-26)
UC-10: Worker at elevation with NO harness OR harness but lanyard not anchored (both violations present).
UC-11: Physical MATERIALS (rebar/offcuts/plywood/debris) visibly blocking a WALKWAY. Not general untidiness.
UC-13: Electrical cable VISIBLY lying on ground / in water / unprotected. (not UC-23 for water/sharp edge)
UC-14: Oil/fuel ACTIVELY LEAKING from machine/plant with no containment. (not UC-42 for spills on ground)
UC-15: Construction waste (bags/rebar/scraps) INSIDE a tunnel segment. (not UC-41 for outdoor waste)
UC-16: Gas cylinder lying or stored without trolley INSIDE a tunnel. (not UC-20 for outdoors)
UC-17: Clutter/waste NEAR an electrical panel or welding machine INSIDE a tunnel.
UC-18: Pit/floor opening/shaft in TUNNEL ACCESS ROUTE with no barricade. (not UC-27 for outdoor excavations)
UC-19: Welding/grinding ACTIVELY HAPPENING with no fire extinguisher or fire blanket visible nearby.
UC-20: O2/acetylene cylinder lying down / unsecured / in direct sunlight OUTDOORS. (not UC-16 for tunnels)
UC-21: Welder/cutter ACTIVELY WORKING without face shield / leather apron / fire-resistant gloves.
UC-22: Wood/oil rags/membrane scraps physically next to ACTIVE hot work zone.
UC-23: Cable SUBMERGED in water OR passing over sharp unprotected edge. (not UC-13 for dry ground)
UC-24: PDB/SDB electrical panel VISIBLE with no rubber insulating mat in front.
UC-25: Live busbars/terminals/conductors VISIBLE inside open or damaged distribution board.
UC-26: Damaged/substandard ladder INSIDE or leading into a deep excavation.
UC-27: Excavation pit/trench/manhole open with NO barricade or guard.
UC-28: Workers INSIDE excavation zone without hard barricades or overhead protection.
UC-29: Standing/stagnant water VISIBLE in active excavation pit.
UC-30: Crane/forklift/mobile lifting machine VISIBLE with no inspection tag.
UC-32: Crane/hoist ACTIVELY LIFTING within reach of live electrical lines.
UC-33: Worker STANDING/WORKING directly beneath suspended load or inside crane swing radius.
UC-34: Loose rebars/cut pieces/debris ON a formwork access platform (ground level).
UC-35: Combustibles/waste PHYSICALLY INSIDE or DIRECTLY AROUND visible equipment cabin or mixer.
UC-36: FORMWORK PLATFORM at elevation missing edge protection/guardrails/toe boards.
UC-37: Workers on FORMWORK PLATFORM without safety harnesses.
UC-38: Scaffolding visible with NO inspection tag OR couplers/pins visibly missing.
UC-39: Water/chemical-laden runoff from curing VISIBLY flowing into or pooled near public drain.
UC-40: Waste bins/piles with MIX of hazardous and general waste together.
UC-41: C&D waste (membrane scraps/concrete debris/plastic litter) accumulated on site.
UC-42: Oil/fuel puddle/stain VISIBLE on ground with NO containment bund/tray. (not UC-14 for leaks)
UC-43: Visible dust CLOUD from chipping/breaking/grinding with no suppression. (cloud in air required)
UC-44: Workers in confined tunnel for prolonged period with visible dust/fumes/noise sources.
UC-45: Worker ACTIVELY chipping/grinding/dusty task without mask/respirator.
UC-46: Worker ACTIVELY handling sharp membrane/materials without cut-resistant gloves.
UC-47: Worker in active work zone VISIBLY missing helmet / hi-vis jacket / safety footwear.
UC-48: Scattered waste/pests/debris visible in food preparation area or rest room.
UC-49: Overflowing dustbins or visibly poor sanitation in welfare/labour colony area.
UC-50: Water leakage or unhygienic wet conditions VISIBLE in site office or designated rest zone.

NEVER use use_case_number = 12 or 31 — RESERVED.
Only assign use_case_number = 0 for hazards matching none of the above.

## STRICT OUTPUT RULES
- hazards_detected: ONLY confirmed, VISIBLE hazards. Silence = not present.
- NEVER add entries saying "no X found" / "not applicable" / location = "N/A".
- NEVER write a checklist of all use cases or explain absent hazards.
- Every entry must have CONCRETE VISUAL EVIDENCE you can describe.

## Output Format — JSON only, no preamble, no markdown fences
{{{{
  "hazard_detected": true,
  "uc_code": "UC-01",
  "reason": "<brief primary hazard description>",
  "confidence": 92.5,
  "scene_description": "<detailed scene description>",
  "hazards_detected": [
    {{{{
      "use_case_number": 1,
      "matched_use_case": "<exact use case description or General Hazard>",
      "observation": "<complete description of what you see and why it is a hazard>",
      "location_in_frame": "<top-left / center / background / etc.>",
      "severity": "CRITICAL | HIGH | MEDIUM | LOW"
    }}}}
  ],
  "compliant_observations": ["<things done correctly>"],
  "overall_risk_level": "CRITICAL | HIGH | MEDIUM | LOW | SAFE",
  "recommended_actions": ["<action 1>", "<action 2>"]
}}}}
"""


def build_user_prompt() -> str:
    return (
        "Analyze this worksite image for ACTUALLY VISIBLE safety hazards only. "
        "Examine every visible worker, structure, walkway, ladder, cylinder, equipment, "
        "cable, excavation, formwork platform, scaffolding, harness, lanyard, edge protection, "
        "safety net, access equipment, waste area, tunnel interior, and welfare facility. "
        "For every hazard CONCRETELY PRESENT AND VISIBLE, write a complete observation "
        "and match it to the most specific registered use case (UC-01 to UC-11, UC-13 to UC-50). "
        "UC-12 and UC-31 are RESERVED — never assign these numbers. "
        "Pay particular attention to: "
        "workers at height not wearing a full-body harness (UC-01); "
        "harness worn but lanyard unanchored (UC-02); "
        "missing handrails/guardrails on elevated platforms (UC-03); "
        "red-tagged scaffolding in use or missing scaffold edge protection (UC-04); "
        "work at height without valid permits or red/green tags (UC-05); "
        "improper or non-standard ladders for site access (UC-06); "
        "unsafe use of access equipment e.g. paint drum or telehandler (UC-07); "
        "absence of safety nets below high-risk zones (UC-08); "
        "damaged or inverted access ladders (UC-09); "
        "workers at elevation with no harness or unanchored lanyard (UC-10); "
        "poor site housekeeping blocking walkways (UC-11); "
        "workers missing helmet, hi-vis jacket, or safety shoes in active zones (UC-47); "
        "scaffolding with no inspection tag or missing couplers (UC-38); "
        "missing edge protection on formwork platforms (UC-36); "
        "workers on formwork without harness (UC-37); "
        "cylinders lying or stored without trolleys inside tunnels (UC-16); "
        "combustibles or waste inside/around equipment cabins or mixers (UC-35, only if cabin/mixer is VISIBLE); "
        "curing water or chemical water stagnation/discharge into drains (UC-39); "
        "waste bins or piles that are not segregated by type (UC-40); "
        "oil or fuel puddles on the ground without secondary containment (UC-42); "
        "water leakage or unhygienic conditions in site offices or rest zones (UC-50). "
        "CRITICAL: Every UC has a STRICT definition — match EXACT hazard type, not analogies. "
        "If a hazard is NOT visible, DO NOT include it. "
        "NEVER write 'there is no visible evidence of X'. NEVER set location_in_frame to 'N/A'. "
        "Only confirmed hazards go in hazards_detected. Return JSON only — no preamble, no markdown."
    )


def qwen_ollama_confirm(crop_pil: Image.Image, detected_classes: List[str]) -> Dict:
    max_size = (512, 512) 
    crop_pil.thumbnail(max_size, Image.Resampling.LANCZOS)
    buffered = io.BytesIO()
    crop_pil.save(buffered, format="JPEG", quality=85)
    img_str = base64.b64encode(buffered.getvalue()).decode("utf-8")

    payload = {
        "model": OLLAMA_MODEL,
        "messages": [
            {"role": "system", "content": build_system_prompt()},
            {"role": "user",   "content": build_user_prompt(), "images": [img_str]}
        ],
        "stream": False,
        "format": "json",
        "options": {"temperature": 0.1, "top_p": 0.9, "num_ctx": 8192}
    }

    try:
        response = requests.post(OLLAMA_CHAT_URL, json=payload, timeout=1200)
        if response.status_code == 200:
            content = response.json().get("message", {}).get("content", "{}")
            start = content.find('{')
            end = content.rfind('}')
            if start != -1 and end != -1:
                clean_content = content[start:end+1]
            else:
                clean_content = content
                
            try:
                return json.loads(clean_content)
            except json.JSONDecodeError:
                print(f"⚠️ [VLM PARSE ERROR] Could not parse JSON. Raw Output: {content[:150]}...")
                return {"hazard_detected": False, "uc_code": "PARSE_ERR", "reason": "Failed to parse VLM response"}
        return {"hazard_detected": False, "uc_code": "HTTP_ERR", "reason": f"HTTP Error {response.status_code}"}
    except Exception as e:
        return {"hazard_detected": False, "uc_code": "EXCEPTION", "reason": f"Error: {e}"}

def vlm_task_worker(crop_pil, detected_classes, bbox, frame_idx, cluster_id, camera_name):
    try:
        res = qwen_ollama_confirm(crop_pil, detected_classes)
        cv2_img = cv2.cvtColor(np.array(crop_pil), cv2.COLOR_RGB2BGR)
        return {
            "bbox": bbox, "frame_idx": frame_idx, "detected": detected_classes, 
            "result": res, "cluster_id": cluster_id, "cv2_img": cv2_img, "camera_name": camera_name
        }
    except Exception as e:
        print(f"⚠️ [VLM WORKER ERROR] Failed to process VLM task: {e}")
        return None

# ==========================================
# AUDIO MESSAGE CONFIGURATION
# ==========================================
HAZARD_AUDIO_MESSAGES = {
    "No_Vest": "Alert! No Safety Vest Detected. Please wear your vest. Paadhukaapu udai illai. Kripaya suraksha vest pehnein.",
    "No_Helmet": "Alert! No Safety Helmet Detected. Please wear your helmet. Thalai kavasam illai. Kripaya helmet pehnein.",
}

AUDIO_FOLDER = "/home/nvidia/Documents/Demo/hazard_audio"

HAZARD_AUDIO_FILES = {
    "No_Vest": "No_Vest.mp3",
    "No_Helmet": "No_Helmet.mp3",
}

def audio_worker():
    while True:
        audio_file = audio_queue.get()
        if audio_file is None:
            break
        try:
            if AUDIO_AVAILABLE and os.path.exists(audio_file):
                print(f"[Audio] Playing: {audio_file}")
                pygame.mixer.music.load(audio_file)
                pygame.mixer.music.play()
                while pygame.mixer.music.get_busy():
                    time.sleep(0.1)
                pygame.mixer.music.unload()
                time.sleep(0.2)
        except Exception as e:
            print(f"[Audio] Error playing alert: {e}")
        audio_queue.task_done()


def trigger_audio_alert(camera_id, code_or_type, reason=""):
    global last_alert_time

    UC_AUDIO_MAP = {
        "UC1": "No_Helmet",
        "UC3": "UC3",
        "UC4": "UC4",
        "UC5": "UC5",
        "UC6": "UC6",
        "UC7": "UC7",
        "UC8": "UC8",
        "UC9": "UC9",
        "UC11": "UC11",
        "UC12": "UC12"
    }

    hazard_key = None
    r = reason.lower()

    if "vest" in r:
        hazard_key = "No_Vest"
    elif "helmet" in r:
        hazard_key = "No_Helmet"
    elif code_or_type in UC_AUDIO_MAP:
        hazard_key = UC_AUDIO_MAP[code_or_type]

    if hazard_key is None:
        return
    if hazard_key not in HAZARD_AUDIO_FILES:
        return

    audio_file = os.path.join(AUDIO_FOLDER, HAZARD_AUDIO_FILES[hazard_key])
    if not os.path.exists(audio_file):
        print(f"[Audio] File missing: {audio_file}")
        return

    now = time.time()
    last_time = last_alert_time.get(hazard_key, 0)
    if now - last_time < ALERT_COOLDOWN:
        return

    last_alert_time[hazard_key] = now
    if audio_queue.qsize() == 0:
        print(f"🔊 {camera_id} → {hazard_key}")
        audio_queue.put(audio_file)

    print(f"[Audio Debug] camera={camera_id} hazard={hazard_key}")


def resolve_yolo_theme(detected_classes):
    for cls in detected_classes:
        n = cls.lower()
        if any(k in n for k in ["helmet", "vest", "boots", "gloves", "mask", "no-helmet", "no-vest", "no-boots", "no-gloves"]): return "PPE"
        if any(k in n for k in ["scaffolding", "harness", "lanyard", "ladder", "toeboard"]): return "Work_at_Height"
        if any(k in n for k in ["crane", "lifting"]): return "Cranes_and_Lifting"
        if any(k in n for k in ["excavator", "forklift", "telehandler", "camion"]): return "Vehicles_Plant_and_Equipment"
        if any(k in n for k in ["boarded-platform", "formwork"]): return "Temporary_Works_Formwork"
    return "Unclassified"

# Settings
SKIP_FRAMES = 20           
FRAME_WIDTH = 640           
ZOOM_ON_DETECTION = True
ZOOM_CLASSES = ["Helmet"] 
ZOOM_COOLDOWN = 5.0 
NO_DETECTION_TIMEOUT = 2.0 
PTZ_COOLDOWN_TIME = 2.0 
HELMET_CLASS_NAME = "No-helmet"
CONFIDENCE_THRESHOLD = 0.30
NMS_IOU = 0.30
LOG_CSV = "hazard_log_v29.csv"

HAZARD_CLASS_COOLDOWN = 60.0  
AUDIO_COOLDOWN = 60.0 
PPE_EMAIL_CONFIDENCE_THRESHOLD = 50

# ─── Per-class display colours (BGR) ─────────────────────────────────────────
CLASS_COLORS = {
    # ── Compliant PPE ──────────────────────────────────────────────────────
    "Helmet":                    (0, 200, 0),
    "Vest":                      (0, 200, 0),
    "Gloves":                    (0, 200, 0),
    "Mask":                      (0, 200, 0),
    "boots":                     (0, 200, 0),
    "harness":                   (0, 200, 0),
    "anchored":                  (0, 200, 0),
    "Lanyard-chain":             (0, 200, 0),
    "toe_board":                 (0, 200, 0),
    "Scaffolding_tags":          (0, 200, 0),
    "ladder_with_outriggers":    (0, 200, 0),
    "mobile_scaffold_outtrigger":(0, 200, 0),
    "Safety-barrier":            (0, 200, 0),
    "Safety Cone":               (0, 200, 0),
    "Safety-bollard":            (0, 200, 0),
    "Barricades":                (0, 200, 0),
    "Fire_Extinguisher":         (0, 200, 0),
    "welding_helmet":            (0, 200, 0),
    # ── Violation / hazard classes ─────────────────────────────────────────
    "No-helmet":                 (0, 0, 255),
    "NO Vest":                   (0, 0, 255),
    "NO Boot":                   (0, 0, 255),
    "No_gloves":                 (0, 0, 255),
    "NO Mask":                   (0, 0, 255),
    "no toeboard":               (0, 0, 255),
    "ladder_without_outriggers": (0, 0, 255),
    "path holes":                (0, 0, 255),
    # ── Activity / equipment (yellow-orange) ───────────────────────────────
    "welding":                   (0, 165, 255),
    "Welding_Equipment":         (0, 165, 255),
    "Grinding":                  (0, 165, 255),
    "smoke":                     (0, 165, 255),
    "Lifting":                   (0, 165, 255),
    "crane":                     (0, 165, 255),
    "Excavator":                 (0, 165, 255),
    "Forklift":                  (0, 165, 255),
    "Telehandler_Bucket":        (0, 165, 255),
    "Camion":                    (0, 165, 255),
    "LPG Cylinders":             (0, 165, 255),
    "Banksman":                  (0, 165, 255),
    "boarded-platform":          (0, 165, 255),
    "Scaffolding":               (0, 165, 255),
    "Excavation-Area":           (0, 165, 255),
    # ── Person (cyan) ──────────────────────────────────────────────────────
    "Person":                    (255, 200, 0),
}
DEFAULT_COLOR = (200, 200, 200)   # grey for any unlisted class

# -------------------------
# GLOBAL HELPERS
# -------------------------
def send_email_alert(image_path, uc_code, reason, camera_name):
    if not EMAIL_ENABLED: return
    def _send():
        try:
            msg = MIMEMultipart()
            msg['From'] = SENDER_EMAIL
            msg['To'] = RECIPIENT_EMAIL
            msg['Subject'] = f"🚨 SAFETY ALERT: {uc_code} Detected - {camera_name}"
            body = f"<h3>Safety Hazard Detected</h3><p><b>Camera:</b> {camera_name}</p><p><b>Hazard Code:</b> {uc_code}</p><p><b>Description:</b> {reason}</p><p><b>Time:</b> {datetime.now().strftime('%Y-%m-%d %H:%M:%S')}</p>"
            msg.attach(MIMEText(body, 'html'))
            if os.path.exists(image_path):
                with open(image_path, 'rb') as f: img_data = f.read()
                image = MIMEImage(img_data, name=os.path.basename(image_path))
                msg.attach(image)
            server = smtplib.SMTP('smtp.gmail.com', 587)
            server.starttls()
            server.login(SENDER_EMAIL, SENDER_PASSWORD)
            server.sendmail(SENDER_EMAIL, RECIPIENT_EMAIL, msg.as_string())
            server.quit()
            print(f"[Email] Alert sent to {RECIPIENT_EMAIL}")
        except Exception as e:
            print(f"[Email] Failed to send: {e}")
    threading.Thread(target=_send).start()

def calculate_iou_simple(boxA, boxB):
    xA = max(boxA[0], boxB[0])
    yA = max(boxA[1], boxB[1])
    xB = min(boxA[2], boxB[2])
    yB = min(boxA[3], boxB[3])
    interArea = max(0, xB - xA) * max(0, yB - yA)
    boxAArea = (boxA[2] - boxA[0]) * (boxA[3] - boxA[1])
    boxBArea = (boxB[2] - boxB[0]) * (boxB[3] - boxB[1])
    denom = float(boxAArea + boxBArea - interArea)
    if denom == 0: return 0
    return interArea / denom

def draw_wrapped_text(img, text, pos, font, font_scale, color, thickness, max_width_pct=0.95):
    try:
        x, y = pos
        img_h, img_w = img.shape[:2]
        max_width_px = int(img_w * max_width_pct)
        words = text.split()
        lines = []
        current_line = ""
        for word in words:
            test_line = current_line + word + " "
            (w, h), _ = cv2.getTextSize(test_line, font, font_scale, thickness)
            if w > max_width_px and current_line != "":
                lines.append(current_line)
                current_line = word + " "
            else:
                current_line = test_line
        lines.append(current_line)
        line_height = int(h * 1.5)
        total_text_h = len(lines) * line_height + 10
        overlay = img.copy()
        cv2.rectangle(overlay, (0, y - h - 5), (img_w, y + total_text_h - h), (0, 0, 0), -1)
        alpha = 0.5
        cv2.addWeighted(overlay, alpha, img, 1 - alpha, 0, img)
        curr_y = y
        for line in lines:
            cv2.putText(img, line, (x+1, curr_y+1), font, font_scale, (0,0,0), thickness+1)
            cv2.putText(img, line, (x, curr_y), font, font_scale, color, thickness)
            curr_y += line_height
    except Exception as e:
        print(f"Error drawing text: {e}")

# ─── Draw a single bounding box + label on a frame ───────────────────────────
def draw_box_with_label(frame, bbox, label, color, font_scale=0.55, thickness=2):
    """Draw bbox and a filled-background label above it."""
    x1, y1, x2, y2 = bbox
    cv2.rectangle(frame, (x1, y1), (x2, y2), color, thickness)
    (tw, th), baseline = cv2.getTextSize(label, cv2.FONT_HERSHEY_SIMPLEX, font_scale, thickness)
    label_y = max(y1 - 4, th + 4)
    cv2.rectangle(frame, (x1, label_y - th - 4), (x1 + tw + 6, label_y + baseline), color, -1)
    lum = 0.299 * color[2] + 0.587 * color[1] + 0.114 * color[0]
    text_color = (0, 0, 0) if lum > 128 else (255, 255, 255)
    cv2.putText(frame, label, (x1 + 3, label_y), cv2.FONT_HERSHEY_SIMPLEX, font_scale, text_color, thickness)

# ─── CHANGED: save evidence with top ribbon + bbox class name only ────────────
def save_yolo_evidence(img, detected_classes, camera_name, hazards=None):
    """
    Save frame evidence with:
      • Top ribbon listing UC code + description
      • Bounding boxes for hazard regions: thin red outline only (no text on box)
    """
    ts       = datetime.now().strftime("%Y%m%d_%H%M%S")
    theme    = resolve_yolo_theme(detected_classes)
    save_dir = THEME_PATHS.get(theme, THEME_PATHS["Unclassified"])
    filename = f"{camera_name}_YOLO_{theme}_{ts}.jpg"
    if not os.path.exists(save_dir):
        os.makedirs(save_dir)
    path = os.path.join(save_dir, filename)

    save_img = img.copy()

    # Draw hazard region bounding boxes — thin red outline only, no text on box
    if hazards:
        for hazard_entry in hazards:
            bbox_disp = hazard_entry[2] if len(hazard_entry) > 2 else None
            if bbox_disp is not None:
                x1, y1, x2, y2 = bbox_disp
                cv2.rectangle(save_img, (x1, y1), (x2, y2), (0, 0, 220), 2)

    # Top ribbon with UC code + description
    if hazards:
        draw_top_ribbon(save_img, hazards)

    cv2.imwrite(path, save_img)
    print(f"[YOLO] Saved → {theme}")
    return path

def is_box_inside(inner, outer):
    xA = max(inner[0], outer[0])
    yA = max(inner[1], outer[1])
    xB = min(inner[2], outer[2])
    yB = min(inner[3], outer[3])
    interArea = max(0, xB - xA) * max(0, yB - yA)
    innerArea = (inner[2] - inner[0]) * (inner[3] - inner[1])
    if innerArea == 0: return False
    return (interArea / innerArea) > 0.7

def is_person_under_equipment(person_box, equip_box):
    p_center_x = (person_box[0] + person_box[2]) / 2
    p_top = person_box[1]
    horizontal_overlap = (p_center_x > equip_box[0]) and (p_center_x < equip_box[2])
    vertical_below = p_top > (equip_box[1] + (equip_box[3]-equip_box[1])*0.5)
    return horizontal_overlap and vertical_below

def boxes_overlap(boxA, boxB):
    return not (boxA[2] < boxB[0] or boxA[0] > boxB[2] or boxA[3] < boxB[1] or boxA[1] > boxB[3])

class DahuaPTZController:
    def __init__(self, ip, username, password, http_port=80, camera_name="PTZ"):
        self.ip = ip
        self.username = username
        self.password = password
        self.http_port = http_port
        self.camera_name = camera_name
        self.ptz_url = f"http://{ip}:{http_port}/cgi-bin/ptz.cgi"
        self.auth = HTTPDigestAuth(username, password)
        self.is_zoomed = False
        self.last_zoom_time = 0
        self.is_rotated = False
        self.zoom_lock = threading.Lock()
        self.session = requests.Session()
        self.session.auth = self.auth
        print(f"[PTZ - {self.camera_name}] Initializing Dahua PTZ Controller at {ip}")

    def ptz_command(self, direction, speed=4, duration=1):
        def task():
            params = {"action": "start", "channel": 0, "code": direction, "arg1": 0, "arg2": speed, "arg3": 0}
            try:
                r = self.session.get(self.ptz_url, params=params, timeout=2)
                time.sleep(duration)
                params["action"] = "stop"
                self.session.get(self.ptz_url, params=params, timeout=2)
                print(f"📡 PTZ {direction} command sent for {self.camera_name}. Status: {r.status_code}")
            except Exception as e:
                print(f"❌ PTZ Error for {self.camera_name}: {e}")
        threading.Thread(target=task, daemon=True).start()

    def goto_preset(self, preset_id=1):
        def task():
            params = {"action": "start", "channel": 0, "code": "GotoPreset", "arg1": 0, "arg2": preset_id, "arg3": 0}
            try:
                r = self.session.get(self.ptz_url, params=params, timeout=2)
                print(f"📡 [PTZ] Returning to Preset {preset_id}. Status: {r.status_code}")
            except Exception as e:
                print(f"❌ Preset Error: {e}")
        threading.Thread(target=task, daemon=True).start()

    def zoom_in(self, speed=5, duration=0.5):
        with self.zoom_lock:
            try:
                url_start = f"{self.ptz_url}?action=start&channel=0&code=ZoomTele&arg1=0&arg2={speed}&arg3=0"
                self.session.get(url_start, timeout=2)
                time.sleep(duration)
                self.stop_zoom()
                self.is_zoomed = True
                self.last_zoom_time = time.time()
                return True
            except Exception:
                return False

    def zoom_out(self, speed=5, duration=0.5):
        with self.zoom_lock:
            try:
                url_start = f"{self.ptz_url}?action=start&channel=0&code=ZoomWide&arg1=0&arg2={speed}&arg3=0"
                self.session.get(url_start, timeout=2)
                time.sleep(duration)
                self.stop_zoom()
                self.is_zoomed = False
                return True
            except Exception:
                return False

    def stop_zoom(self):
        try:
            url_stop = f"{self.ptz_url}?action=stop&channel=0&code=ZoomTele&arg1=0&arg2=0&arg3=0"
            self.session.get(url_stop, timeout=1)
        except Exception:
            pass

    def reset_zoom(self):
        if self.is_zoomed:
            self.zoom_out(duration=1.0)
            self.is_zoomed = False

CUSTOM_CLASS_NAMES = [
    "Banksman", "Barricades", "Camion", "Excavation-Area", "Excavator",
    "Fire_Extinguisher", "Forklift", "Gloves", "Grinding", "Helmet",
    "LPG Cylinders", "Lanyard-chain", "Lifting", "Mask", "NO Boot",
    "NO Mask", "NO Vest", "No-helmet", "No_gloves", "Person",
    "Safety Cone", "Safety-barrier", "Safety-bollard", "Scaffolding",
    "Scaffolding_tags", "Telehandler_Bucket", "Vest", "Welding_Equipment",
    "anchored", "boarded-platform", "boots", "crane", "harness",
    "ladder_with_outriggers", "ladder_without_outriggers", 
    "mobile_scaffold_outtrigger", "no toeboard", "path holes", "smoke", 
    "toe_board", "welding", "welding_helmet"
]

class WebcamStream:
    def __init__(self, src=0):
        self.stream = cv2.VideoCapture(src)
        if not self.stream.isOpened():
            print(f"Warning: Could not open stream {src}")
        (self.grabbed, self.frame) = self.stream.read()
        self.stopped = False

    def start(self):
        t = threading.Thread(target=self.update, args=())
        t.daemon = True
        t.start()
        return self

    def update(self):
        while True:
            if self.stopped: return
            (self.grabbed, self.frame) = self.stream.read()
            if not self.grabbed:
                self.stopped = True
                return

    def read(self):
        return self.frame

    def stop(self):
        self.stopped = True

def ensure_csv_log():
    if not os.path.exists(LOG_CSV):
        with open(LOG_CSV, "w", newline="", encoding="utf-8") as f:
            writer = csv.writer(f)
            writer.writerow(["timestamp","camera","uc_code","hazard_detected","reason","detections","frame_index"])

def log_confirmed(camera_name, uc_code, hazard_detected, reason, detected_classes, frame_idx):
    ensure_csv_log()
    t = datetime.utcnow().isoformat()
    with open(LOG_CSV,"a",newline="",encoding="utf-8") as f:
        csv.writer(f).writerow([
            t, camera_name, uc_code, hazard_detected, reason,
            ";".join(detected_classes), frame_idx
        ])

def process_camera_stream(camera_config, shared_model, shared_executor, shared_display_frames, shared_frame_lock, stop_event):
    global last_seen_target_time
    global global_target_preset
    hazard_start_time = None

    camera_name = camera_config['NAME']
    rtsp_url = camera_config['RTSP_URL']
    role = camera_config.get('ROLE', 'BULLET')
    
    ptz_controller = None
    try:
        ptz_controller = DahuaPTZController(
            camera_config['DAHUA_IP'], camera_config['DAHUA_USERNAME'], 
            camera_config['DAHUA_PASSWORD'], camera_config['DAHUA_HTTP_PORT'], camera_name
        )
    except Exception as e:
        print(f"[{camera_name}] PTZ Init Error: {e}")

    vs = WebcamStream(rtsp_url).start()
    time.sleep(1.0)

    frame_idx = 0
    zoom_active = False
    last_zoom_detection_time = 0
    hazard_specific_cooldowns = {}
    pending_futures = []
    last_detections = []

    PTZ_ROTATION_WAIT_TIME = 4.0

    while not stop_event.is_set():
        frame = vs.read()
        if frame is None:
            time.sleep(0.01)
            continue

        frame_idx += 1
        h0, w0 = frame.shape[:2]

        if FRAME_WIDTH and w0 != FRAME_WIDTH:
            scale = FRAME_WIDTH / float(w0)
            new_h = int(h0 * scale)
            display_frame = cv2.resize(frame, (FRAME_WIDTH, new_h))
        else:
            display_frame = frame.copy()
            scale = 1.0

        current_time = time.time()

        # ── per-frame state ────────────────────────────────────────────────
        current_frame_hazards = []   # list of (uc_code, reason, bbox_or_None)
        all_detections_this_frame = last_detections  # carry forward between skipped frames

        if frame_idx % SKIP_FRAMES == 0:
            results = shared_model.predict(
                display_frame,
                conf=CONFIDENCE_THRESHOLD,
                iou=NMS_IOU,
                imgsz=FRAME_WIDTH,
                device=0,
                verbose=False
            )
            detections = []

            person_boxes, no_helmet_boxes, no_vest_boxes, no_boot_boxes = [], [], [], []
            no_gloves_boxes, harness_boxes, lanyard_boxes, excavation_boxes = [], [], [], []
            barricade_boxes, lifting_equipment_boxes, scaffolding_boxes = [], [], []
            scaffolding_tag_boxes, ladder_unsafe_boxes, smoke_boxes = [], [], []
            mask_boxes, no_mask_boxes, welding_activity_boxes = [], [], []
            welding_helmet_boxes, grinding_boxes = [], []

            all_detected_classes = []
            helmet_in_view = False

            if results and len(results) > 0:
                for b in results[0].boxes:
                    xyxy = b.xyxy[0].tolist()
                    conf = float(b.conf[0])
                    cls_id = int(b.cls[0])
                    cls_name = CUSTOM_CLASS_NAMES[cls_id] if cls_id < len(CUSTOM_CLASS_NAMES) else str(cls_id)
                    bbox = list(map(int, xyxy))

                    detections.append({"bbox": bbox, "conf": conf, "class_name": cls_name})
                    all_detected_classes.append(cls_name)

                    item = {'coords': bbox, 'name': cls_name, 'conf': conf}
                    cn_lower = cls_name.lower()

                    if cn_lower == HELMET_CLASS_NAME.lower(): helmet_in_view = True

                    if "person" in cn_lower: person_boxes.append(item)
                    if "no-helmet" in cn_lower or "no_helmet" in cn_lower: no_helmet_boxes.append(item)
                    if "no vest" in cn_lower or "no-vest" in cn_lower or "no_vest" in cn_lower: no_vest_boxes.append(item)
                    if "no boot" in cn_lower or "no_boot" in cn_lower or "no-boot" in cn_lower: no_boot_boxes.append(item)
                    if "no gloves" in cn_lower or "no_gloves" in cn_lower: no_gloves_boxes.append(item)
                    if "harness" in cn_lower: harness_boxes.append(item)
                    if "lanyard" in cn_lower: lanyard_boxes.append(item)
                    if "excavation" in cn_lower: excavation_boxes.append(item)
                    if "barricade" in cn_lower: barricade_boxes.append(item)
                    if "lifting" in cn_lower: lifting_equipment_boxes.append(item)
                    if "scaffolding" in cn_lower: scaffolding_boxes.append(item)
                    if "scaffolding_tag" in cn_lower: scaffolding_tag_boxes.append(item)
                    if "ladder" in cn_lower: ladder_unsafe_boxes.append(item)
                    if "smoke" in cn_lower: smoke_boxes.append(item)
                    if "mask" in cn_lower and "no" not in cn_lower: mask_boxes.append(item)
                    if "no mask" in cn_lower: no_mask_boxes.append(item)
                    if "welding" in cn_lower: welding_activity_boxes.append(item)
                    if "welding_helmet" in cn_lower: welding_helmet_boxes.append(item)
                    if "grinding" in cn_lower: grinding_boxes.append(item)

            last_detections = detections
            all_detections_this_frame = detections

            # ── PTZ rotation logic ─────────────────────────────────────────
            if role == "BULLET" and no_helmet_boxes:
                if not rotation_event.is_set():
                    ip_address = camera_config.get('DAHUA_IP', '')
                    if ip_address.endswith('108'):
                        global_target_preset = 2
                    elif ip_address.endswith('107'):
                        global_target_preset = 3
                    else:
                        global_target_preset = 1
                    print(f"🔔 ACTION: {camera_name} detected No-helmet. Signaling PTZ → Preset {global_target_preset}.")
                    rotation_event.set()
                with time_lock:
                    last_seen_target_time = current_time

            if role == "PTZ":
                if rotation_event.is_set() and not ptz_controller.is_rotated:
                    print(f"📡 ACTION: Moving PTZ to Preset {global_target_preset}.")
                    ptz_controller.goto_preset(global_target_preset)
                    ptz_controller.is_rotated = True
                    with time_lock:
                        last_seen_target_time = current_time

                if ptz_controller.is_rotated:
                    if helmet_in_view:
                        with time_lock:
                            last_seen_target_time = current_time
                    with time_lock:
                        time_since_last_seen = current_time - last_seen_target_time
                    if time_since_last_seen > PTZ_ROTATION_WAIT_TIME:
                        print(f"⏳ ACTION: Area clear for {PTZ_ROTATION_WAIT_TIME}s. Returning to Preset 1.")
                        ptz_controller.goto_preset(1)
                        ptz_controller.is_rotated = False
                        rotation_event.clear()

            if ptz_controller and ZOOM_ON_DETECTION:
                zoom_triggered = any(cls_name in ZOOM_CLASSES for cls_name in all_detected_classes)
                if zoom_triggered:
                    last_zoom_detection_time = current_time
                    if not zoom_active and ptz_controller.zoom_in():
                        zoom_active = True
                elif zoom_active and (current_time - last_zoom_detection_time) > NO_DETECTION_TIMEOUT:
                    if ptz_controller.zoom_out():
                        zoom_active = False

            # ── HAZARD LOGIC (YOLO) — collect (uc_code, reason, bbox) ─────
            for person_info in person_boxes:
                person_bbox = person_info['coords']
                violation_type = []
                max_conf = 0
                for ppe_box in no_helmet_boxes + no_vest_boxes + no_boot_boxes:
                    if calculate_iou_simple(person_bbox, ppe_box['coords']) > 0.1:
                        violation_type.append(ppe_box['name'])
                        max_conf = max(max_conf, ppe_box['conf'] * 100)
                if violation_type and max_conf >= PPE_EMAIL_CONFIDENCE_THRESHOLD:
                    current_frame_hazards.append(('UC47', f"Missing: {', '.join(violation_type)}", person_bbox))

            if excavation_boxes and not barricade_boxes:
                ex_box = excavation_boxes[0]['coords']
                current_frame_hazards.append(('UC28', "Excavation No Barricade", ex_box))

            for load_box_det in lifting_equipment_boxes:
                load_box = load_box_det['coords']
                for person_box_det in person_boxes:
                    if is_person_under_equipment(person_box_det['coords'], load_box):
                        current_frame_hazards.append(('UC33', "Under Suspended Load", person_box_det['coords']))

            if scaffolding_boxes:
                if not any(calculate_iou_simple(s['coords'], t['coords']) > 0.05 for s in scaffolding_boxes for t in scaffolding_tag_boxes):
                    current_frame_hazards.append(('UC38', "Scaffolding Missing Tag", scaffolding_boxes[0]['coords']))



            for ladder_box_det in ladder_unsafe_boxes:
                for excavation_box_det in excavation_boxes:
                    if boxes_overlap(ladder_box_det['coords'], excavation_box_det['coords']):
                        current_frame_hazards.append(('UC6', "Unsecured Ladder in Excavation", ladder_box_det['coords']))

            if smoke_boxes:
                for s_box in smoke_boxes:
                    for p_box in person_boxes:
                        if boxes_overlap(p_box['coords'], s_box['coords']) and not any(calculate_iou_simple(d['coords'], p_box['coords']) > 0.1 for d in mask_boxes):
                            current_frame_hazards.append(('UC45', "Smoke & No Mask", p_box['coords']))

            for equip_list, code, msg in [
                (welding_activity_boxes, 'UC21',  "Welding No Helmet"),
                (grinding_boxes,         'UC21', "Grinding No Shield")
            ]:
                if equip_list:
                    for eq in equip_list:
                        for p_box in person_boxes:
                            if boxes_overlap(p_box['coords'], eq['coords']) and not any(calculate_iou_simple(d['coords'], p_box['coords']) > 0.1 for d in welding_helmet_boxes):
                                current_frame_hazards.append((code, msg, p_box['coords']))



            # ── Robot stop ─────────────────────────────────────────────────
            if current_frame_hazards:
                if hazard_start_time is None:
                    hazard_start_time = current_time
                if current_time - hazard_start_time > 1.0:
                    if not global_robot_controller.bot_stopped:
                        print("🚨 ROBOT STOP TRIGGERED (YOLO)")
                        global_robot_controller.report_violation()
            else:
                hazard_start_time = None

            # ── Alert / save / log for YOLO hazards ───────────────────────
            if current_frame_hazards:
                for uc_code, reason, _bbox in current_frame_hazards:
                    last_time = hazard_specific_cooldowns.get(uc_code, 0)
                    if (current_time - last_time) > HAZARD_CLASS_COOLDOWN:
                        print(f"[{camera_name}] 🚨 YOLO DETECTED: {uc_code} - {reason}")
                        clean_save = display_frame.copy()
                        img_path = save_yolo_evidence(display_frame, all_detected_classes, camera_name, hazards=current_frame_hazards)
                        log_confirmed(camera_name, uc_code, True, reason, [uc_code], frame_idx)
                        if img_path:
                            send_to_backend(img_path, uc_code, reason, camera_name)
                            send_email_alert(img_path, uc_code, reason, camera_name)
                        hazard_specific_cooldowns[uc_code] = current_time
                        log_event(camera_name=camera_name, uc_code=uc_code, description=reason,
                                  theme=resolve_yolo_theme(all_detected_classes), source="YOLO", image_path=img_path)
                    trigger_audio_alert(camera_name, uc_code, reason)

            # ── VLM global scan ────────────────────────────────────────────
            global_key = "Global_VLM_Scan"
            last_global_scan = hazard_specific_cooldowns.get(global_key, 0)
            if (current_time - last_global_scan) > HAZARD_CLASS_COOLDOWN:
                if len(pending_futures) < MAX_PENDING_VLM:
                    print(f"[{camera_name}] 🌍 VLM CHECKING ALL USE CASES (Global Scan)...")
                    hazard_specific_cooldowns[global_key] = current_time
                    full_img_pil = Image.fromarray(cv2.cvtColor(frame, cv2.COLOR_BGR2RGB))
                    future = shared_executor.submit(vlm_task_worker, full_img_pil, ["Global_Scene_Scan"],
                                                   (0, 0, w0, h0), frame_idx, -1, camera_name)
                    pending_futures.append(future)

        # ── Process VLM results ────────────────────────────────────────────
        done = [f for f in pending_futures if f.done()]
        for f in done:
            pending_futures.remove(f)
            res = f.result()
            if not res:
                continue
            result_data = res['result']
            hazard_detected = result_data.get('hazard_detected', False)
            uc_code = result_data.get('uc_code', 'UNKNOWN')
            reason = result_data.get('reason', 'No description provided')

            if hazard_detected and uc_code != "SAFE":
                print(f"[{camera_name}] 🔴 VLM HAZARD: {uc_code} - {reason}")
                uc_code_clean = uc_code.split('_')[0]
                if not global_robot_controller.bot_stopped:
                    print(f"🚨 ROBOT STOP TRIGGERED (VLM - {uc_code_clean})")
                    global_robot_controller.report_violation()
                img_path = save_evidence(res['cv2_img'], uc_code, camera_name, "VLM", reason)
                meta = resolve_uc_metadata(uc_code_clean)
                log_event(camera_name=camera_name, uc_code=uc_code_clean, description=reason,
                          theme=meta["category"], source="VLM", image_path=img_path)
                if img_path:
                    send_to_backend(img_path, uc_code_clean, reason, camera_name)
                    send_email_alert(img_path, uc_code, reason, camera_name)
                trigger_audio_alert(camera_name, uc_code_clean, reason)
            else:
                print(f"[{camera_name}] 🟢 VLM SAFE — skipped")

        # ==================================================================
        # DISPLAY RENDERING
        # ==================================================================

        # 1. Draw ALL YOLO detections — class name only, no confidence score
        for det in all_detections_this_frame:
            bbox     = det['bbox']
            cls_name = det['class_name']
            color    = CLASS_COLORS.get(cls_name, DEFAULT_COLOR)
            draw_box_with_label(display_frame, bbox, cls_name, color)

        # 2. Draw hazard region bounding boxes — thin red outline only, no text on box
        for hazard_entry in current_frame_hazards:
            bbox_disp = hazard_entry[2] if len(hazard_entry) > 2 else None
            if bbox_disp is not None:
                x1, y1, x2, y2 = bbox_disp
                cv2.rectangle(display_frame, (x1, y1), (x2, y2), (0, 0, 220), 2)

        # 3. Top ribbon — UC code + description for every hazard this frame
        draw_top_ribbon(display_frame, current_frame_hazards)

        with shared_frame_lock:
            shared_display_frames[camera_name] = display_frame

    if ptz_controller and zoom_active:
        ptz_controller.reset_zoom()
    vs.stop()
    print(f"[{camera_name}] Thread Stopped.")


def run_pipeline():
    if not YOLO_AVAILABLE:
        print("Ultralytics not installed.")
        return

    print("Loading YOLO model:", YOLO_MODEL_PATH)
    shared_model = YOLO(YOLO_MODEL_PATH, task="detect")
    init_db()
    start_db_worker()

    shared_executor = ThreadPoolExecutor(max_workers=VLM_WORKERS)
    shared_display_frames = {}
    shared_frame_lock = threading.Lock()
    stop_events = []
    threads = []

    print("="*60)
    print(f"🚀 STARTING VLM + YOLO PIPELINE WITH ROBOT API & BACKEND SYNC")
    print("="*60)

    for config in ALL_CAMERA_CONFIGS:
        stop_event = threading.Event()
        stop_events.append(stop_event)
        t = threading.Thread(
            target=process_camera_stream,
            args=(config, shared_model, shared_executor, shared_display_frames, shared_frame_lock, stop_event),
            daemon=True
        )
        t.start()
        threads.append(t)
        time.sleep(1.0)

    try:
        while True:
            frames_to_show = {}
            with shared_frame_lock:
                frames_to_show = shared_display_frames.copy()
            if not frames_to_show and not any(t.is_alive() for t in threads):
                break
            for cam_name, frame in frames_to_show.items():
                cv2.imshow(cam_name, frame)
            key = cv2.waitKey(1) & 0xFF
            if key in [27, ord('q')]:
                print("\n[Main] Stopping...")
                for e in stop_events:
                    e.set()
                break
            time.sleep(0.01)
    except KeyboardInterrupt:
        print("\n[Main] Keyboard Interrupt.")
        for e in stop_events:
            e.set()
    finally:
        audio_queue.put(None)
        shutdown_db()
        global_robot_controller.shutdown()
        shared_executor.shutdown(wait=False)
        cv2.destroyAllWindows()
        print("System Shutdown.")


# =========================
# START AUDIO WORKER
# =========================
if AUDIO_AVAILABLE:
    audio_thread = threading.Thread(target=audio_worker, daemon=True)
    audio_thread.start()

if __name__ == "__main__":
    run_pipeline()
