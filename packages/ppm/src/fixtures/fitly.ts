import type { Project } from "../schema";

export const fitly: Project = {
  "schemaVersion": 1,
  "id": "prj_fitly",
  "name": "Fitly",
  "appId": "com.example.fitly",
  "theme": {
    "platformStyle": "material",
    "tokens": {
      "primary": "#4F46E5",
      "background": "#FFFFFF",
      "onBackground": "#111827"
    }
  },
  "state": [],
  "screens": [
    {
      "id": "scr_home",
      "name": "Home",
      "route": "/home",
      "root": {
        "id": "nd_scr_home_root",
        "type": "Column",
        "name": "HomeRoot",
        "props": {},
        "events": {},
        "children": [
          {
            "id": "nd_scr_home_bar",
            "type": "TopAppBar",
            "name": "AppBar",
            "props": {
              "title": "Fitly"
            },
            "events": {},
            "children": []
          },
          {
            "id": "nd_home_t",
            "type": "Text",
            "name": "Greeting",
            "props": {
              "text": "Welcome back!"
            },
            "events": {},
            "children": []
          },
          {
            "id": "nd_home_b",
            "type": "Button",
            "name": "StartWorkout",
            "props": {
              "label": "Start workout"
            },
            "events": {
              "onClick": [
                {
                  "type": "navigate",
                  "to": "scr_workout"
                }
              ]
            },
            "children": []
          }
        ]
      }
    },
    {
      "id": "scr_workout",
      "name": "Workout",
      "route": "/workout",
      "root": {
        "id": "nd_scr_workout_root",
        "type": "Column",
        "name": "WorkoutRoot",
        "props": {},
        "events": {},
        "children": [
          {
            "id": "nd_scr_workout_bar",
            "type": "TopAppBar",
            "name": "AppBar",
            "props": {
              "title": "Workout"
            },
            "events": {},
            "children": []
          },
          {
            "id": "nd_wo_t",
            "type": "Text",
            "name": "Exercise",
            "props": {
              "text": "Push-ups"
            },
            "events": {},
            "children": []
          },
          {
            "id": "nd_wo_b",
            "type": "Button",
            "name": "Done",
            "props": {
              "label": "Finish"
            },
            "events": {
              "onClick": [
                {
                  "type": "goBack"
                }
              ]
            },
            "children": []
          }
        ]
      }
    },
    {
      "id": "scr_stats",
      "name": "Stats",
      "route": "/stats",
      "root": {
        "id": "nd_scr_stats_root",
        "type": "Column",
        "name": "StatsRoot",
        "props": {},
        "events": {},
        "children": [
          {
            "id": "nd_scr_stats_bar",
            "type": "TopAppBar",
            "name": "AppBar",
            "props": {
              "title": "Stats"
            },
            "events": {},
            "children": []
          },
          {
            "id": "nd_st_t",
            "type": "Text",
            "name": "Summary",
            "props": {
              "text": "This week: 4 workouts"
            },
            "events": {},
            "children": []
          }
        ]
      }
    },
    {
      "id": "scr_profile",
      "name": "Profile",
      "route": "/profile",
      "root": {
        "id": "nd_scr_profile_root",
        "type": "Column",
        "name": "ProfileRoot",
        "props": {},
        "events": {},
        "children": [
          {
            "id": "nd_scr_profile_bar",
            "type": "TopAppBar",
            "name": "AppBar",
            "props": {
              "title": "Profile"
            },
            "events": {},
            "children": []
          },
          {
            "id": "nd_pr_t",
            "type": "Text",
            "name": "Name",
            "props": {
              "text": "Alex Rivera"
            },
            "events": {},
            "children": []
          },
          {
            "id": "nd_pr_s",
            "type": "Switch",
            "name": "Reminders",
            "props": {
              "checked": true
            },
            "events": {},
            "children": []
          }
        ]
      }
    },
    {
      "id": "scr_settings",
      "name": "Settings",
      "route": "/settings",
      "root": {
        "id": "nd_scr_settings_root",
        "type": "Column",
        "name": "SettingsRoot",
        "props": {},
        "events": {},
        "children": [
          {
            "id": "nd_scr_settings_bar",
            "type": "TopAppBar",
            "name": "AppBar",
            "props": {
              "title": "Settings"
            },
            "events": {},
            "children": []
          },
          {
            "id": "nd_se_t",
            "type": "Text",
            "name": "About",
            "props": {
              "text": "Fitly 1.0"
            },
            "events": {},
            "children": []
          }
        ]
      }
    }
  ],
  "navigation": {
    "type": "stack",
    "startScreen": "scr_home",
    "edges": [
      {
        "id": "edge_1",
        "from": "scr_home",
        "to": "scr_workout"
      }
    ],
    "tabs": []
  },
  "capabilities": [
    {
      "id": "notifications",
      "enabled": true,
      "reason": "Workout reminders"
    }
  ],
  "dataSources": []
} as Project;
