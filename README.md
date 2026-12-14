# BIOPLANT 3D
### Industrial Biodiesel Manufacturing Digital Twin & Dynamic Process Simulation Platform

<p align="center">
  <strong>From Raw Feedstock to Finished Fuel — Experience the Entire Chemical Plant in 3D.</strong>
</p>

<p align="center">
  An interactive industrial digital twin integrating chemical process engineering, dynamic simulation, 3D plant visualization, equipment modeling, process analytics and real-time operating intelligence.
</p>

---

## 1. Overview

**BIOPLANT 3D** is an advanced, interactive chemical engineering simulation platform designed to digitally model and explore a complete industrial biodiesel manufacturing facility.

The platform simulates the production of biodiesel from Waste Cooking Oil (WCO), covering the complete manufacturing lifecycle — from raw material receiving and pretreatment to transesterification, phase separation, methanol recovery, purification, drying and final product storage.

Unlike conventional process dashboards or static process flow diagrams, BIOPLANT 3D combines an interactive three-dimensional industrial plant environment with an interconnected engineering calculation engine.

Users can configure process operating conditions, modify feedstock properties, inspect individual equipment, execute simulations, analyze material and energy balances, monitor process performance and evaluate production outcomes.

The platform aims to bring together the capabilities of:

- Industrial Digital Twin Technology
- Chemical Process Simulation
- 3D CAD-Style Equipment Visualization
- Dynamic Process Monitoring
- Process Engineering Analytics
- Equipment Performance Evaluation
- Industrial Process Control

**The central objective is to transform an entire chemical manufacturing facility into an interactive, configurable and simulation-driven virtual environment.**

---

## 2. Project Vision

BIOPLANT 3D is built around a simple engineering principle:

**Every input influences a process, every process affects downstream operations, and every operation contributes to the final production outcome.**

The platform is designed so that changing an operating parameter does not merely change a displayed number. Instead, the connected process models must recalculate the relevant material flows, operating conditions, equipment loading and production results.

For example, increasing the waste cooking oil feed rate can influence:

- Methanol requirements.
- Catalyst consumption.
- Reactor loading.
- Residence time.
- Reaction conversion.
- Separation requirements.
- Methanol recovery.
- Purification capacity.
- Heating and cooling requirements.
- Biodiesel production.
- Glycerol generation.
- Equipment utilization.

This interconnected approach is fundamental to the BIOPLANT 3D simulation architecture.

---

## 3. Core Capabilities

| Module | Description |
|---|---|
| 3D Digital Twin | Interactive visualization of the complete industrial facility |
| CAD Equipment Explorer | Detailed inspection of individual industrial equipment |
| Dynamic Simulation | Time-dependent process state and variable monitoring |
| Process Configuration | Editable feedstock and operating parameters |
| Material Balance | Component-wise input and output calculations |
| Energy Analysis | Heating, cooling and utility requirements |
| PFD | Interactive process flow diagram |
| P&ID | Process instrumentation and control representation |
| Equipment Library | Technical specifications and equipment information |
| Product Quality | Biodiesel quality parameter assessment |
| Scenario Manager | Save and compare operating configurations |
| Process Control | Simulated PID controllers and process monitoring |
| Engineering Reports | Exportable simulation results and reports |

---

# 4. Complete Biodiesel Manufacturing Process

BIOPLANT 3D represents the entire biodiesel production facility through interconnected process units.

### Overall Process Flow

```mermaid
flowchart TD
    A["Waste Cooking Oil Receiving"]
    B["Feedstock Storage"]
    C["Filtration and Pretreatment"]
    D["FFA Reduction / Esterification"]
    E["Methanol and Catalyst Preparation"]
    F["Transesterification Reactor"]
    G["Phase Separation"]
    H["Methanol Recovery"]
    I["Biodiesel Purification"]
    J["Vacuum Drying"]
    K["Final Product Storage"]
    L["Crude Glycerol Treatment"]

    A --> B --> C --> D
    D --> F
    E --> F
    F --> G
    G --> H
    G --> I
    H --> I
    I --> J --> K
    G --> L
    H --> L
```

### Process Unit Breakdown

| Unit | Process Section | Main Equipment |
|---|---|---|
| U100 | Feed Receiving | Storage tanks, transfer pumps, filters |
| U200 | Pretreatment | Heating systems, filtration, esterification reactor |
| U300 | Chemical Preparation | Methanol tank, catalyst mixing vessel, dosing pumps |
| U400 | Transesterification | CSTR, agitator, heating jacket |
| U500 | Phase Separation | Settling vessel, decanter |
| U600 | Methanol Recovery | Evaporator, condenser, recovery tank |
| U700 | Purification | Washing vessel, adsorption column |
| U800 | Drying | Vacuum dryer, condenser, final filter |
| U900 | Product Storage | Biodiesel storage and dispatch equipment |
| U1000 | Glycerol Treatment | Neutralization and glycerol recovery equipment |

Each unit has its own equipment, operating variables, process connections and engineering information.

---

# 5. Interactive 3D Digital Twin

One of the central features of BIOPLANT 3D is its three-dimensional industrial plant environment.

The application is designed to represent the actual process arrangement through an interactive virtual facility.

### 3D Plant Visualization

The virtual plant includes:

- Industrial storage tanks.
- CSTR reactors.
- Heat exchangers.
- Pumps and motors.
- Separation vessels.
- Methanol recovery equipment.
- Condensers.
- Filtration systems.
- Drying equipment.
- Industrial pipelines.
- Structural steel arrangements.
- Maintenance platforms.
- Pipe racks and supports.
- Valves and instrumentation.

### Visualization Modes

**Industrial Plant Mode**

Provides a complete facility-level visualization with industrial structures, process equipment, pipelines and operating-state indicators.

**Engineering CAD Mode**

Provides detailed inspection of individual equipment, including sectional views, component identification, dimensions and exploded views where supported by the model.

### Interactive Controls

- Orbit camera.
- Pan and zoom.
- Isometric view.
- Top, front and side views.
- Equipment selection.
- Equipment isolation.
- Sectional inspection.
- Exploded view.
- Pipeline visibility.
- Equipment labels.
- Camera reset.
- Fullscreen immersive mode.

### Fullscreen 3D Experience

BIOPLANT 3D includes a dedicated immersive plant exploration experience.

The 3D viewport can occupy the entire screen, hiding unnecessary navigation, analytics and information panels.

The original 3D scene and simulation state are retained during the transition.

Users can continue exploring equipment, rotating the plant, inspecting process units and monitoring simulated operations.

---

# 6. Dynamic Process Simulation Engine

The simulation engine is designed to connect the process units into one integrated manufacturing system.

### Simulation Capabilities

**Material Balance**

Calculate material entering, leaving, accumulating and recycling through the process.

**Energy Balance**

Estimate energy requirements associated with:

- Feedstock preheating.
- Reactor heating.
- Methanol recovery.
- Condensation.
- Product drying.
- Cooling utilities.

**Reaction Modeling**

Represent triglyceride conversion into fatty acid methyl esters and glycerol.

Simplified reaction:

\[
TG+3CH_3OH \rightleftharpoons 3FAME+Glycerol
\]

**Separation Modeling**

Represent biodiesel-rich and glycerol-rich phase separation, methanol distribution and separation performance.

**Recycle Modeling**

Account for recovered methanol and its return to the chemical preparation section.

**Dynamic Monitoring**

Track operating variables as the simulation advances through time.

### Simulation Controls

- Start.
- Pause.
- Resume.
- Stop.
- Reset.
- Single-step execution.
- Simulation speed adjustment.
- Simulation time monitoring.

The platform distinguishes between steady-state engineering calculations and dynamic state evolution.

All simulation outputs should be derived from documented equations, model assumptions and current operating inputs rather than arbitrary random values.

---

# 7. Input Configuration System

The platform allows users to configure different operating conditions.

### Feedstock Parameters

- Waste cooking oil feed rate.
- Oil density.
- Moisture content.
- Free fatty acid content.
- Impurity concentration.
- Feedstock composition.
- Initial temperature.

### Reaction Parameters

- Reactor temperature.
- Reactor pressure.
- Methanol-to-oil molar ratio.
- Catalyst concentration.
- Residence time.
- Agitation speed.
- Reaction conversion.

### Separation Parameters

- Settling time.
- Separation efficiency.
- Phase distribution.

### Purification Parameters

- Washing water flow rate.
- Washing efficiency.
- Adsorbent consumption.
- Drying temperature.
- Final moisture target.

### Energy Parameters

- Heating requirements.
- Cooling requirements.
- Utility flow rates.
- Energy consumption.

The configuration system is intended to provide numerical inputs, sliders, unit information, validation and saved operating scenarios.

---

# 8. Engineering Analytics

BIOPLANT 3D is designed to provide a detailed engineering overview of the complete production process.

### A. Production Analysis

- Total feedstock consumption.
- Biodiesel production rate.
- Daily production.
- Glycerol generation.
- Conversion.
- Product recovery.
- Production efficiency.

### B. Material Balance

The platform tracks major process components:

- Waste cooking oil.
- Triglycerides.
- Methanol.
- Sodium hydroxide.
- Water.
- Fatty acid methyl esters.
- Glycerol.
- Soap.
- Unreacted materials.
- Recycled streams.
- Waste streams.

### C. Energy Analysis

Monitor:

- Reactor heating duty.
- Feed preheating duty.
- Methanol recovery duty.
- Condenser duty.
- Drying energy.
- Total energy requirement.
- Specific energy consumption.

### D. Equipment Performance

Each equipment item can provide:

- Equipment tag.
- Equipment type.
- Design capacity.
- Operating capacity.
- Temperature.
- Pressure.
- Mass flow.
- Liquid level.
- Power consumption.
- Capacity utilization.
- Performance indicators.

---

# 9. Process Flow Diagram and P&ID

The platform incorporates engineering-style process diagrams.

### Process Flow Diagram

The PFD represents the complete manufacturing process, including:

- Equipment identification.
- Stream numbers.
- Flow directions.
- Material connections.
- Recycle connections.
- Utility streams.

Individual process streams can be inspected for:

- Mass flow rate.
- Temperature.
- Pressure.
- Composition.
- Phase.
- Enthalpy, where modeled.

### Piping and Instrumentation Diagram

The P&ID environment represents:

- Control valves.
- Flow transmitters.
- Temperature transmitters.
- Pressure transmitters.
- Level controllers.
- Pumps.
- Instrumentation loops.
- Process equipment connections.

These are conceptual engineering representations and are not automatically construction-ready plant drawings.

---

# 10. Process Control and Monitoring

BIOPLANT 3D incorporates a simulated process control environment.

Control functions include:

- Reactor temperature control.
- Reactor level control.
- Feed flow control.
- Pressure monitoring.
- Pump speed control.
- Valve position control.

PID controller parameters:

- Proportional gain.
- Integral time.
- Derivative time.

The control environment is intended to demonstrate how process variables, setpoints and controller outputs interact.

It is a virtual simulation feature and is not intended for direct control of industrial equipment.

---

# 11. Biodiesel Product Quality Analysis

The final biodiesel product can be evaluated using important fuel-quality parameters.

| Parameter | Engineering purpose |
|---|---|
| Density | Evaluates fuel physical properties |
| Kinematic viscosity | Evaluates flow characteristics |
| Acid value | Indicates acidic constituents |
| Water content | Evaluates moisture contamination |
| Methanol content | Evaluates residual alcohol |
| Free glycerol | Evaluates glycerol contamination |
| Total glycerol | Evaluates glycerol-related impurities |

The platform is designed to compare available results against applicable ASTM D6751 and EN 14214 requirements.

Reference limits, test methods, units and compliance status should be configurable and tied to the applicable standard edition.

Calculated estimates must remain clearly distinguished from actual laboratory test results.

---

# 12. Scenario Management

Different operating configurations can be created, saved and compared.

Example simulation scenarios:

1. Low feedstock flow.
2. High feedstock flow.
3. High FFA feedstock.
4. High moisture feedstock.
5. Low reaction conversion.
6. Increased methanol ratio.
7. Alternative catalyst loading.
8. Poor phase separation.
9. Improved methanol recovery.
10. Alternative purification methods.

Scenario comparison can evaluate:

- Biodiesel production.
- Methanol consumption.
- Catalyst consumption.
- Glycerol production.
- Energy requirement.
- Product recovery.
- Equipment utilization.
- Product quality indicators.

The objective is to understand the impact of different process configurations on the overall manufacturing performance.

---

# 13. Technology Stack

The proposed architecture uses modern web technologies and scientific computing libraries.

| Layer | Technology |
|---|---|
| Frontend | React, TypeScript, Vite |
| Styling | Tailwind CSS |
| 3D Rendering | Three.js |
| 3D Components | React Three Fiber, Drei |
| Data Visualization | Recharts / Plotly |
| Icons | Lucide |
| Backend | Python, FastAPI |
| Numerical Computing | NumPy, SciPy |
| Data Processing | Pandas |
| Validation | Pydantic |
| Database | SQLite / PostgreSQL |
| Communication | REST API, WebSocket |

The exact technologies and versions should match the actual implementation in the repository.

---

# 14. System Architecture

```mermaid
flowchart TB
    A["User Interface"]
    B["3D Digital Twin"]
    C["Input Configuration"]
    D["Process Monitoring"]
    E["Simulation API"]
    F["Simulation Engine"]

    G["Material Balance"]
    H["Energy Balance"]
    I["Reaction Models"]
    J["Separation Models"]
    K["Equipment Models"]
    L["Recycle Calculations"]

    M["Simulation Database"]
    N["Analytics Engine"]
    O["Reports and Exports"]

    A --> B
    A --> C
    A --> D

    B --> E
    C --> E
    D --> E

    E --> F

    F --> G
    F --> H
    F --> I
    F --> J
    F --> K
    F --> L

    G --> M
    H --> M
    I --> M
    J --> M
    K --> M
    L --> M

    M --> N
    N --> O
    N --> A
```

The intended architecture separates the visual interface from the chemical engineering calculation engine.

This allows the simulation engine to be extended to other chemical manufacturing processes without rebuilding the complete visualization system.

---

# 15. Installation and Setup

The following instructions describe the proposed React and Python architecture. Adapt commands to the actual repository structure if the project uses a different implementation.

### Prerequisites

Install:

- Node.js LTS.
- npm.
- Python 3.11 or compatible version.
- Git.
- Visual Studio Code.

Verify the installations:

```bash
node --version
npm --version
python --version
git --version
```

### Step 1 — Clone the Repository

```bash
git clone YOUR_REPOSITORY_URL
```

Navigate into the project:

```bash
cd BIOPLANT-3D
```

### Step 2 — Install Frontend Dependencies

```bash
npm install
```

### Step 3 — Configure Backend Environment

Navigate to the backend directory:

```bash
cd backend
```

Create a virtual environment:

```bash
python -m venv venv
```

Activate it on Windows:

```bash
venv\Scripts\activate
```

Install dependencies:

```bash
pip install -r requirements.txt
```

### Step 4 — Start Backend

```bash
uvicorn main:app --reload --host 127.0.0.1 --port 8000
```

Backend API:

```text
http://127.0.0.1:8000
```

API documentation:

```text
http://127.0.0.1:8000/docs
```

### Step 5 — Start Frontend

Open another terminal in the project root:

```bash
npm run dev
```

Open the local development URL displayed in your terminal, typically:

```text
http://localhost:5173
```

---

# 16. Example Project Structure

The following is a suggested modular architecture, not a claim about the current repository structure.

```text
BIOPLANT-3D/
│
├── frontend/
│   ├── public/
│   │
│   ├── src/
│   │   ├── components/
│   │   │   ├── Dashboard/
│   │   │   ├── Navigation/
│   │   │   ├── Equipment/
│   │   │   ├── Charts/
│   │   │   └── Controls/
│   │   │
│   │   ├── three/
│   │   │   ├── PlantScene/
│   │   │   ├── EquipmentModels/
│   │   │   ├── Pipelines/
│   │   │   ├── Materials/
│   │   │   └── Camera/
│   │   │
│   │   ├── pages/
│   │   ├── simulation/
│   │   ├── services/
│   │   ├── hooks/
│   │   ├── store/
│   │   └── App.tsx
│   │
│   └── package.json
│
├── backend/
│   ├── simulation/
│   │   ├── mass_balance.py
│   │   ├── energy_balance.py
│   │   ├── reaction_model.py
│   │   ├── separation_model.py
│   │   ├── equipment_models.py
│   │   └── dynamic_solver.py
│   │
│   ├── api/
│   ├── database/
│   ├── models/
│   ├── reports/
│   ├── tests/
│   ├── main.py
│   └── requirements.txt
│
├── documentation/
├── simulation_cases/
├── README.md
└── .gitignore
```

---

# 17. Engineering Models and Scientific Limitations

BIOPLANT 3D is intended as an educational and engineering simulation environment.

Its results depend on the mathematical models, thermodynamic properties, kinetic parameters, equipment assumptions and input data used.

Important engineering considerations:

- Reaction kinetics require experimentally supported parameters.
- Phase equilibrium requires appropriate thermodynamic models.
- Methanol recovery requires vapor-liquid equilibrium and energy calculations.
- Equipment sizing requires appropriate design equations and constraints.
- Biodiesel quality estimates cannot replace laboratory testing.
- Industrial scale-up requires additional validation.
- Dynamic models must account for accumulation and equipment response.

The application must distinguish between measured, user-specified, literature-derived, assumed and calculated values.

A visually realistic 3D facility does not automatically represent a validated industrial plant.

BIOPLANT 3D is not a certified process safety system or a replacement for professional plant design, process hazard analysis or industrial control systems.

---

# 18. Future Development Roadmap

### Phase I — Core Simulation
- Complete process connectivity.
- Component mass balances.
- Energy balances.
- Reaction modeling.
- Equipment-level calculations.

### Phase II — Advanced 3D Environment
- Detailed CAD equipment models.
- Industrial plant architecture.
- Advanced materials and lighting.
- Improved pipeline modeling.
- Immersive plant navigation.

### Phase III — Advanced Process Engineering
- More rigorous thermodynamic models.
- Advanced separation calculations.
- Equipment sizing.
- Process optimization.
- Dynamic control modeling.

### Phase IV — Industrial Digital Twin
- Historical simulation databases.
- Advanced scenario management.
- Live external data integration.
- Virtual instrumentation.
- Predictive performance analysis.

### Phase V — Multi-Plant Simulation Framework
Expand the platform to support additional chemical manufacturing facilities:

- Green Hydrogen Production.
- Methanol Synthesis.
- Ammonia Production.
- Waste-to-Energy Processing.
- Industrial Wastewater Treatment.
- Chemical Separation Facilities.
- Petroleum Refining.

---

# 19. Project Significance

BIOPLANT 3D demonstrates the potential integration of several major chemical engineering disciplines within one interactive environment.

**Chemical Reaction Engineering:** Modeling the transesterification process and conversion behavior.

**Mass Transfer:** Representing separation, purification and methanol recovery.

**Heat Transfer:** Estimating heating, cooling and thermal requirements.

**Fluid Mechanics:** Representing fluid transportation, pipelines and pumping systems.

**Process Control:** Demonstrating process variables, instrumentation and PID control.

**Process Design:** Organizing equipment, plant layout and process flow diagrams.

**Computational Engineering:** Implementing numerical models, simulation algorithms and engineering calculations.

The project provides a unified environment for understanding how individual chemical engineering operations interact within a complete manufacturing facility.

---

# 20. Contribution

Contributions and suggestions are welcome.

Potential contribution areas include:

- Chemical reaction models.
- Thermodynamic calculations.
- Equipment geometry.
- Process flow modeling.
- Simulation validation.
- Three-dimensional visualization.
- Engineering analytics.
- User interface improvements.

All engineering contributions should include appropriate assumptions, units, equations and validation information.

---

# 21. License

This project is distributed under the MIT License, subject to the terms specified in the repository's LICENSE file.

---

<p align="center">
  <strong>BIOPLANT 3D</strong>
  <br/>
  Engineering the Future of Chemical Process Simulation.
  <br/><br/>
  <em>Visualize. Simulate. Analyze. Engineer.</em>
</p>
