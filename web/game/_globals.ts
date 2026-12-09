// Global variables, in the order the bytecode numbers them, with their starting values (step 3; src/vm/typedefs.ts).
// Initialisers that aren't constants run in the global init below (`var/global x = expr`; translated once from the bytecode, now the source).
import * as rt from "#runtime";
import type { Frame } from "#runtime";

rt.globals([
	["last_irc_status", null],
	["PRcounts", null],
	["error_last_seen", null],
	["error_cooldown", null],
	["last_irc_status", null],
	["clockwork_construction_value", null],
	["clockwork_caches", null],
	["active_daemons", null],
	["all_clockwork_objects", null],
	["all_clockwork_mobs", null],
	["clockwork_component_cache", null],
	["ratvar_awakens", null],
	["clockwork_gateway_activated", null],
	["all_scripture", null],
	["bitflags", null],
	["pointed_types", null],
	["bloody_footprints_cache", null],
	["ghost_accs_options", null],
	["ghost_others_options", null],
	["special_roles", null],
	["string_cache", null],
	["string_filename_current_key", null],
	["cmp_field", null],
	["friendly_animal_types", null],
	["E", null],
	["Sqrt2", null],
	["sqrtTable", null],
	["skin_tones", null],
	["species_list", null],
	["roundstart_species", null],
	["command_name", null],
	["syndicate_code_phrase", null],
	["syndicate_code_response", null],
	["zero_character_only", null],
	["hex_characters", null],
	["alphabet", null],
	["binary", null],
	["midnight_rollovers", null],
	["rollovercheck_last_timeofday", null],
	["can_embed_types", null],
	["WALLITEMS", null],
	["WALLITEMS_EXTERNAL", null],
	["WALLITEMS_INVERSE", null],
	["dview_mob", null],
	["valid_HTTPSGet", null],
	["sortInstance", null],
	["revdata", null],
	["host", null],
	["join_motd", null],
	["station_name", null],
	["game_version", null],
	["changelog_hash", null],
	["ooc_allowed", null],
	["dooc_allowed", null],
	["abandon_allowed", null],
	["enter_allowed", null],
	["guests_allowed", null],
	["shuttle_frozen", null],
	["shuttle_left", null],
	["tinted_weldhelh", null],
	["Debug", null],
	["Debug2", null],
	["MAX_EX_DEVESTATION_RANGE", null],
	["MAX_EX_HEAVY_RANGE", null],
	["MAX_EX_LIGHT_RANGE", null],
	["MAX_EX_FLASH_RANGE", null],
	["MAX_EX_FLAME_RANGE", null],
	["DYN_EX_SCALE", null],
	["master_mode", null],
	["secret_force_mode", null],
	["wavesecret", null],
	["start_state", null],
	["blood_target", null],
	["blood_target_image", null],
	["blood_target_reset_timer", null],
	["sac_mind", null],
	["sac_image", null],
	["cult_vote_called", null],
	["cult_mastered", null],
	["reckoning_complete", null],
	["sac_complete", null],
	["cult_narsie", null],
	["summon_spots", null],
	["NEARSIGHTBLOCK", null],
	["EPILEPSYBLOCK", null],
	["COUGHBLOCK", null],
	["TOURETTESBLOCK", null],
	["NERVOUSBLOCK", null],
	["BLINDBLOCK", null],
	["DEAFBLOCK", null],
	["HULKBLOCK", null],
	["TELEBLOCK", null],
	["FIREBLOCK", null],
	["XRAYBLOCK", null],
	["CLUMSYBLOCK", null],
	["STRANGEBLOCK", null],
	["RACEBLOCK", null],
	["bad_se_blocks", null],
	["good_se_blocks", null],
	["op_se_blocks", null],
	["NULLED_SE", null],
	["NULLED_UI", null],
	["global_mutations", null],
	["bad_mutations", null],
	["good_mutations", null],
	["not_good_mutations", null],
	["log_directory", null],
	["world_game_log", null],
	["world_runtime_log", null],
	["world_attack_log", null],
	["world_href_log", null],
	["round_id", null],
	["config_error_log", null],
	["bombers", null],
	["admin_log", null],
	["lastsignalers", null],
	["lawchanges", null],
	["combatlog", null],
	["IClog", null],
	["OOClog", null],
	["adminlog", null],
	["individual_log_list", null],
	["active_turfs_startlist", null],
	["admin_notice", null],
	["timezoneOffset", null],
	["fileaccess_timer", null],
	["TAB", null],
	["data_core", null],
	["CELLRATE", null],
	["CHARGELEVEL", null],
	["powernets", null],
	["bsa_unlock", null],
	["hair_styles_list", null],
	["hair_styles_male_list", null],
	["hair_styles_female_list", null],
	["facial_hair_styles_list", null],
	["facial_hair_styles_male_list", null],
	["facial_hair_styles_female_list", null],
	["underwear_list", null],
	["underwear_m", null],
	["underwear_f", null],
	["undershirt_list", null],
	["undershirt_m", null],
	["undershirt_f", null],
	["socks_list", null],
	["body_markings_list", null],
	["tails_list_lizard", null],
	["animated_tails_list_lizard", null],
	["snouts_list", null],
	["horns_list", null],
	["frills_list", null],
	["spines_list", null],
	["legs_list", null],
	["animated_spines_list", null],
	["tails_list_human", null],
	["animated_tails_list_human", null],
	["ears_list", null],
	["wings_list", null],
	["wings_open_list", null],
	["r_wings_list", null],
	["ghost_forms_with_directions_list", null],
	["ghost_forms_with_accessories_list", null],
	["security_depts_prefs", null],
	["backbaglist", null],
	["uplink_spawn_loc_list", null],
	["female_clothing_icons", null],
	["hit_appends", null],
	["scarySounds", null],
	["TAGGERLOCATIONS", null],
	["guitar_notes", null],
	["station_prefixes", null],
	["station_names", null],
	["station_suffixes", null],
	["greek_letters", null],
	["phonetic_alphabet", null],
	["numbers_as_words", null],
	["station_numerals", null],
	["admiral_messages", null],
	["maintenance_loot", null],
	["cardinal", null],
	["alldirs", null],
	["diagonals", null],
	["accessable_z_levels", null],
	["global_map", null],
	["landmarks_list", null],
	["start_landmarks_list", null],
	["department_security_spawns", null],
	["generic_event_spawns", null],
	["wizardstart", null],
	["newplayer_start", null],
	["prisonwarp", null],
	["holdingfacility", null],
	["xeno_spawn", null],
	["tdome1", null],
	["tdome2", null],
	["tdomeobserve", null],
	["tdomeadmin", null],
	["prisonwarped", null],
	["blobstart", null],
	["secequipment", null],
	["deathsquadspawn", null],
	["emergencyresponseteamspawn", null],
	["ruin_landmarks", null],
	["awaydestinations", null],
	["sortedAreas", null],
	["all_abstract_markers", null],
	["commendations", null],
	["clients", null],
	["admins", null],
	["deadmins", null],
	["directory", null],
	["stealthminID", null],
	["player_list", null],
	["mob_list", null],
	["mob_directory", null],
	["living_mob_list", null],
	["dead_mob_list", null],
	["joined_player_list", null],
	["silicon_mobs", null],
	["ai_list", null],
	["pai_list", null],
	["available_ai_shells", null],
	["simple_animals", null],
	["language_datum_instances", null],
	["all_languages", null],
	["ai_names", null],
	["wizard_first", null],
	["wizard_second", null],
	["ninja_titles", null],
	["ninja_names", null],
	["commando_names", null],
	["first_names_male", null],
	["first_names_female", null],
	["last_names", null],
	["lizard_names_male", null],
	["lizard_names_female", null],
	["clown_names", null],
	["mime_names", null],
	["carp_names", null],
	["golem_names", null],
	["plasmaman_names", null],
	["posibrain_names", null],
	["verbs", null],
	["adjectives", null],
	["cable_list", null],
	["portals", null],
	["airlocks", null],
	["mechas_list", null],
	["shuttle_caller_list", null],
	["machines", null],
	["syndicate_shuttle_boards", null],
	["navbeacons", null],
	["teleportbeacons", null],
	["deliverybeacons", null],
	["deliverybeacontags", null],
	["nuke_list", null],
	["alarmdisplay", null],
	["singularities", null],
	["chemical_reactions_list", null],
	["chemical_reagents_list", null],
	["materials_list", null],
	["tech_list", null],
	["surgeries_list", null],
	["crafting_recipes", null],
	["rcd_list", null],
	["apcs_list", null],
	["tracked_implants", null],
	["tracked_chem_implants", null],
	["poi_list", null],
	["pinpointer_list", null],
	["zombie_infection_list", null],
	["meteor_list", null],
	["active_jammers", null],
	["ladders", null],
	["trophy_cases", null],
	["wire_color_directory", null],
	["wire_name_directory", null],
	["ai_status_displays", null],
	["poll_ignore", null],
	["typecache_mob", null],
	["runechat_colors", null],
	["lighting_update_lights", null],
	["lighting_update_corners", null],
	["lighting_update_objects", null],
	["explosions", null],
	["huds", null],
	["mutations_list", null],
	["allDevils", null],
	["lawlorify", null],
	["devil_pre_title", null],
	["devil_title", null],
	["devil_syllable", null],
	["devil_suffix", null],
	["active_alternate_appearances", null],
	["blood_splatter_icons", null],
	["all_radios", null],
	["radiochannels", null],
	["reverseradiochannels", null],
	["SYND_FREQ", 1213],
	["SUPP_FREQ", 1347],
	["SERV_FREQ", 1349],
	["SCI_FREQ", 1351],
	["COMM_FREQ", 1353],
	["MED_FREQ", 1355],
	["ENG_FREQ", 1357],
	["SEC_FREQ", 1359],
	["CENTCOM_FREQ", 1337],
	["AIPRIV_FREQ", 1447],
	["REDTEAM_FREQ", 1215],
	["BLUETEAM_FREQ", 1217],
	["RADIO_TO_AIRALARM", null],
	["RADIO_FROM_AIRALARM", null],
	["RADIO_CHAT", null],
	["RADIO_ATMOSIA", null],
	["RADIO_NAVBEACONS", null],
	["RADIO_AIRLOCK", null],
	["RADIO_MAGNETS", null],
	["freqtospan", null],
	["teleportlocs", null],
	["the_station_areas", null],
	["possible_items", null],
	["possible_items_special", null],
	["blobs", null],
	["blob_cores", null],
	["overminds", null],
	["blob_nodes", null],
	["blobs_legit", null],
	["possible_changeling_IDs", null],
	["slots", null],
	["slot2slot", null],
	["slot2type", null],
	["hivemind_bank", null],
	["sacrificed", null],
	["rune_types", null],
	["teleport_runes", null],
	["wall_runes", null],
	["gang_name_pool", null],
	["gang_colors_pool", null],
	["gang_outfit_pool", null],
	["blacklisted_malf_machines", null],
	["meteor_wave_delay", null],
	["meteors_normal", null],
	["meteors_threatening", null],
	["meteors_catastrophic", null],
	["meteorsB", null],
	["meteorsC", null],
	["meteorsSPOOKY", null],
	["hsboxspawn", null],
	["announcement_systems", null],
	["doppler_arrays", null],
	["news_network", null],
	["allCasters", null],
	["req_console_assistance", null],
	["req_console_supplies", null],
	["req_console_information", null],
	["allConsoles", null],
	["time_last_changed_position", null],
	["crewmonitor", null],
	["possible_uplinker_IDs", null],
	["pipeID2State", null],
	["telecomms_list", null],
	["recentmessages", null],
	["message_delay", null],
	["year", null],
	["year_integer", null],
	["fire_overlay", null],
	["rpg_loot_items", null],
	["acid_overlay", null],
	["GPS_list", null],
	["PDAs", null],
	["rod_recipes", null],
	["glass_recipes", null],
	["reinforced_glass_recipes", null],
	["human_recipes", null],
	["corgi_recipes", null],
	["monkey_recipes", null],
	["xeno_recipes", null],
	["leather_recipes", null],
	["sinew_recipes", null],
	["sandstone_recipes", null],
	["sandbag_recipes", null],
	["diamond_recipes", null],
	["uranium_recipes", null],
	["plasma_recipes", null],
	["gold_recipes", null],
	["silver_recipes", null],
	["clown_recipes", null],
	["titanium_recipes", null],
	["plastitanium_recipes", null],
	["snow_recipes", null],
	["adamantine_recipes", null],
	["abductor_recipes", null],
	["metal_recipes", null],
	["plasteel_recipes", null],
	["wood_recipes", null],
	["cloth_recipes", null],
	["cardboard_recipes", null],
	["runed_metal_recipes", null],
	["brass_recipes", null],
	["plastic_recipes", null],
	["paperframe_recipes", null],
	["disposalpipeID2State", null],
	["RPD_recipes", null],
	["biblenames", null],
	["biblestates", null],
	["bibleitemstates", null],
	["globalBlankCanvases", null],
	["crematoriums", null],
	["admin_ranks", null],
	["admin_verbs_default", null],
	["admin_verbs_admin", null],
	["admin_verbs_ban", null],
	["admin_verbs_sounds", null],
	["admin_verbs_fun", null],
	["admin_verbs_spawn", null],
	["admin_verbs_server", null],
	["admin_verbs_debug", null],
	["admin_verbs_possess", null],
	["admin_verbs_permissions", null],
	["admin_verbs_poll", null],
	["admin_verbs_hideable", null],
	["admin_datums", null],
	["CMinutes", null],
	["Banlist", null],
	["whitelist", null],
	["ahelp_tickets", null],
	["AdminProcCaller", null],
	["AdminProcCallCount", null],
	["admin_verbs_debug_mapping", null],
	["say_disabled", null],
	["VVlocked", null],
	["VVicon_edit_lock", null],
	["VVckey_edit", null],
	["VVpixelmovement", null],
	["highlander", null],
	["custom_outfits", null],
	["meta_gas_info", null],
	["gaslist_cache", null],
	["hardcoded_gases", null],
	["the_gateway", null],
	["potentialRandomZlevels", null],
	["sc_safecode1", null],
	["sc_safecode2", null],
	["sc_safecode3", null],
	["sc_safecode4", null],
	["sc_safecode5", null],
	["exports_list", null],
	["asset_datums", null],
	["clientmessages", null],
	["preferences_datums", null],
	["ghost_forms", null],
	["ghost_orbits", null],
	["normal_ooc_colour", null],
	["total_runtimes", null],
	["total_runtimes_skipped", null],
	["error_cache", null],
	["iconCache", null],
	["debugFileOutput", null],
	["duplicate_forbidden_vars", null],
	["html_interfaces", null],
	["access_security", 1],
	["access_brig", 2],
	["access_armory", 3],
	["access_forensics_lockers", 4],
	["access_medical", 5],
	["access_morgue", 6],
	["access_tox", 7],
	["access_tox_storage", 8],
	["access_genetics", 9],
	["access_engine", 10],
	["access_engine_equip", 11],
	["access_maint_tunnels", 12],
	["access_external_airlocks", 13],
	["access_emergency_storage", 14],
	["access_change_ids", 15],
	["access_ai_upload", 16],
	["access_teleporter", 17],
	["access_eva", 18],
	["access_heads", 19],
	["access_captain", 20],
	["access_all_personal_lockers", 21],
	["access_chapel_office", 22],
	["access_tech_storage", 23],
	["access_atmospherics", 24],
	["access_bar", 25],
	["access_janitor", 26],
	["access_crematorium", 27],
	["access_kitchen", 28],
	["access_robotics", 29],
	["access_rd", 30],
	["access_cargo", 31],
	["access_construction", 32],
	["access_chemistry", 33],
	["access_cargo_bot", 34],
	["access_hydroponics", 35],
	["access_manufacturing", 36],
	["access_library", 37],
	["access_lawyer", 38],
	["access_virology", 39],
	["access_cmo", 40],
	["access_qm", 41],
	["access_court", 42],
	["access_surgery", 45],
	["access_theatre", 46],
	["access_research", 47],
	["access_mining", 48],
	["access_mining_office", 49],
	["access_mailsorting", 50],
	["access_mint", 51],
	["access_mint_vault", 52],
	["access_heads_vault", 53],
	["access_mining_station", 54],
	["access_xenobiology", 55],
	["access_ce", 56],
	["access_hop", 57],
	["access_hos", 58],
	["access_RC_announce", 59],
	["access_keycard_auth", 60],
	["access_tcomsat", 61],
	["access_gateway", 62],
	["access_sec_doors", 63],
	["access_mineral_storeroom", 64],
	["access_minisat", 65],
	["access_weapons", 66],
	["access_network", 67],
	["access_cloning", 68],
	["access_cent_general", 101],
	["access_cent_thunder", 102],
	["access_cent_specops", 103],
	["access_cent_medical", 104],
	["access_cent_living", 105],
	["access_cent_storage", 106],
	["access_cent_teleporter", 107],
	["access_cent_captain", 109],
	["access_cent_bar", 110],
	["access_syndicate", 150],
	["access_syndicate_leader", 151],
	["access_away_general", 200],
	["access_away_maint", 201],
	["access_away_med", 202],
	["access_away_sec", 203],
	["access_away_engine", 204],
	["access_away_generic1", 205],
	["access_away_generic2", 206],
	["access_away_generic3", 207],
	["access_away_generic4", 208],
	["command_positions", null],
	["engineering_positions", null],
	["medical_positions", null],
	["science_positions", null],
	["supply_positions", null],
	["civilian_positions", null],
	["security_positions", null],
	["nonhuman_positions", null],
	["available_depts", null],
	["cachedbooks", null],
	["LIGHTING_CORNER_DIAGONAL", null],
	["all_lighting_objects", null],
	["use_preloader", null],
	["_preloader", null],
	["total_extraction_beacons", null],
	["marker_beacon_colors", null],
	["ghost_images_default", null],
	["ghost_images_simple", null],
	["observer_default_invisibility", null],
	["department_radio_prefixes", null],
	["department_radio_keys", null],
	["ventcrawl_machinery", null],
	["posibrain_notify_cooldown", null],
	["vox_sounds", null],
	["cameranet", null],
	["parasites", null],
	["protected_objects", null],
	["AISwarmers", null],
	["AISwarmersByType", null],
	["AISwarmerCapsByType", null],
	["ntnet_global", null],
	["employmentCabinets", null],
	["cable_coil_recipes", null],
	["gravity_generators", null],
	["rad_collectors", null],
	["blacklisted_tesla_types", null],
	["message_servers", null],
	["necropolis_gate", null],
	["keycard_events", null],
	["emergency_access", null],
	["security_level", null],
	["reboot_mode", null],
	["blacklisted_cargo_types", null],
	["z_levels_list", null],
	["spells", null],
	["FrozenAccounts", null],
	["stockExchange", null],
	["admin_state", null],
	["always_state", null],
	["conscious_state", null],
	["contained_state", null],
	["deep_inventory_state", null],
	["default_state", null],
	["hands_state", null],
	["human_adjacent_state", null],
	["inventory_state", null],
	["language_menu_state", null],
	["not_incapacitated_state", null],
	["not_incapacitated_turf_state", null],
	["notcontained_state", null],
	["observer_state", null],
	["physical_state", null],
	["self_state", null],
	["z_state", null],
	["uplinks", null],
	["uplink_items", null],
	["menulist", null],
	["restart_clear", 0],
	["restart_timeout", 0],
	["restart_count", 0],
	["current_ticklimit", 60],
	["failure_strikes", 0],
	["loader", null],
	["spent", null],
	["timer", null],
	["head", null],
	["last_invoke_warning", 0],
	["bucket_auto_reset", 1],
	["banned_gets", null],
	["banned_edits", null],
	["defend_phrases", null],
	["return_phrases", null],
	["summoned_minions", 0],
	["create_mob_html", null],
	["create_object_html", null],
	["create_turf_html", null],
	["nextid", 1],
	["record_id_num", null],
	["emote_list", null],
	["id_counter", 0],
	["default_martial_art", null],
	["mania_messages", null],
	["flee_messages", null],
	["turnoff_messages", null],
	["powerloss_messages", null],
	["advance_cures", null],
	["SYMPTOM_ACTIVATION_PROB", 5],
	["possible_colors", null],
	["pointers", null],
	["neovgre_penalty", null],
	["inathneq_penalty", null],
	["sevtug_penalty", null],
	["nezbere_penalty", null],
	["nzcrentr_penalty", null],
	["damage_heal_order", null],
	["heal_finish_messages", null],
	["nzcrentr_insults", null],
	["prev_cost", 0],
	["defaults", null],
	["ticket_counter", 0],
	["pipenetwarnings", null],
	["originals_recieved", null],
	["copies_recieved", null],
	["discoveredPlants", null],
	["coverable_turfs", null],
	["prefixespositive", null],
	["prefixesnegative", null],
	["suffixes", null],
	["chemical_mob_spawn_meancritters", null],
	["chemical_mob_spawn_nicecritters", null],
	["asset_list", null],
	["janitors", 0],
	["endings", null],
	["base_syllables", null],
	["random_speech_verbs", null],
	["fextensions", null],
	["extensions", null],
	["spooks", null],
	["file_uid", 0],
	["nttransfer_uid", 0],
	["ntnrc_uid", 0],
	["outlets", null],
	["default_tokens", null],
	["humanoid_icon_cache", null],
	["gaussian_next", null],
	["church_name", null],
	["religion_name", null],
	["syndicate_name", null],
	["next_channel", null],
	["stealthkey", null],
	["pre_generated_list", null],
	["pre_generated_list", null],
	["bicon_cache", null],
	["random_reagents", null],
	["space_gas", null],
	["icons_to_ignore_at_floor_init", null],
	["intercom_range_display_status", null],
	["cidcheck", null],
	["tokens", null],
	["cidcheck_failedckeys", null],
	["cidcheck_spoofckeys", null],
	["void", null],
	["banned_edits", null],
	["careful_edits", null],
	["dummy_lighting_corner", null],
	["lefts", null],
	["rights", null],
	["lefts", null],
	["rights", null],
	["damage_heal_order", null],
	["crit_allowed_modes", null],
	["unconscious_allowed_modes", null],
	["one_character_prefix", null],
	["eavesdropping_modes", null],
	["electrocution_skeleton_anim", null],
	["limb_icon_cache", null],
	["announcing_vox", null],
	["slime_colours", null],
	["possible_true_names", null],
	["damage_heal_order", null],
	["sharedWanted", null],
	["sharedIgnore", null],
	["greyscale_overlay", null],
	["consumed_mobs", null],
	["googly_eyes", null],
	["cap_living", null],
	["cap_dead", null],
	["swarmer_caps", null],
	["mulebot_count", null],
	["chicken_count", 0],
	["next_mob_id", 0],
	["freeze_item_icons", null],
	["blacklisted_vars", null],
	["states", null],
	["multiverse", null],
	["standard_station_regex", null],
	["banned_books", null],
	["ntnet_card_uid", 1],
	["warned", null],
	["damaged_clothes_icons", null],
	["curselimit", 0],
	["curses", null],
	["modes", null],
	["non_simple_animals", null],
	["possible_answers", null],
	["charge_items", null],
	["damage_heal_order", null],
	["damage_heal_order", null],
	["active_phylacteries", 0],
	["airlock_overlays", null],
	["dumb_rev_heads", null],
	["iconsetids", null],
	["pipeimages", null],
	["CIRC_LEFT", 1],
	["CIRC_RIGHT", 2],
	["bomb_set", null],
	["blacklisted_items", null],
	["brine_types", null],
	["GM", null],
	["zones", null],
	["songs", null],
	["force_answer_call", 0],
	["holopads", null],
	["gl_uid", 1],
	["allowed_devices", null],
	["valid_items", null],
	["ctf_object_typecache", null],
	["arena_reset", 0],
	["allowed_items", null],
	["blacklist", null],
	["current", null],
	["blend_items", null],
	["juice_items", null],
	["dried_items", null],
	["top_layer", null],
	["gid", 0],
	["available_vr_spawnpoints", null],
	["narnar", null],
	["blocked_overlay", null],
	["halo", null],
	["vitality", 0],
	["damage_heal_order", null],
	["revives_used", 0],
	["AllTeleporters", null],
	["approved_passengers", null],
	["blacklisted_turfs", null],
	["slots", null],
	["non_fakeattack_weapons", null],
	["rage_messages", null],
	["component_refund", null],
	["delay_cost", 2500],
	["delay_cost_increase", 750],
	["delay_remaining", 0],
	["hex_states", null],
	["daemon_glow", null],
	["component_glow", null],
	["linked_caches", 0],
	["blacklisted_pylon_turfs", null],
	["injected_reagents", null],
	["torn", null],
	["paper", null],
	["nest_overlay", null],
	["possible_upgrades", null],
	["blacklisted_glowshroom_turfs", null],
	["blacklisted_turfs", null],
	["rotations", null],
	["double_rotations", null],
	["box_rotations", null],
	["ignore_typecache", null],
	["top_overlay", null],
	["door_overlay", null],
	["dais_overlay", null],
	["top_overlay", null],
	["atvcover", null],
	["bike_music", null],
	["overlay", null],
	["global_uid", 0],
	["config", null],
	["comms_key", "default_pwd"],
	["comms_allowed", 0],
	["medal_hub", null],
	["medal_pass", " "],
	["medals_enabled", 1],
	["sqladdress", "localhost"],
	["sqlport", "3306"],
	["sqlfdbkdb", "test"],
	["sqlfdbklogin", "root"],
	["sqlfdbkpass", ""],
	["sqlfdbktableprefix", ""],
	["Failsafe", null],
	["GLOB", null],
	["Master", null],
	["SSacid", null],
	["SSair", null],
	["SSassets", null],
	["SSatoms", null],
	["SSaugury", null],
	["SSblackbox", null],
	["SScommunications", null],
	["SSdbcore", null],
	["SSdisease", null],
	["SSevents", null],
	["SSfire_burning", null],
	["SSgarbage", null],
	["SSicon_smooth", null],
	["SSinbounds", null],
	["SSipintel", null],
	["SSjob", null],
	["SSlanguage", null],
	["SSlighting", null],
	["SSmachines", null],
	["SSmapping", null],
	["SSminimap", null],
	["SSmobs", null],
	["SSnpcpool", null],
	["SSorbit", null],
	["SSpai", null],
	["SSparallax", null],
	["SSpersistence", null],
	["SSradio", null],
	["SSreligion", null],
	["SSserver_maint", null],
	["SSshuttle", null],
	["SSspacedrift", null],
	["SSsqueak", null],
	["SSstickyban", null],
	["SSsun", null],
	["SStgui", null],
	["SSthrowing", null],
	["SSticker", null],
	["SStime_track", null],
	["SStimer", null],
	["SStitle", null],
	["SSvote", null],
	["SSweather", null],
	["SSfastprocess", null],
	["SSfields", null],
	["SSflightpacks", null],
	["SSobj", null],
	["SSoverlays", null],
	["SSprocessing", null],
	["modelCache", null],
	["space_key", null],
	["UNIX", "UNIX"],
	["NORTH", 1],
	["SOUTH", 2],
	["EAST", 4],
	["WEST", 8],
	["NORTHEAST", 5],
	["NORTHWEST", 9],
	["SOUTHEAST", 6],
	["SOUTHWEST", 10],
	["UP", 16],
	["DOWN", 32],
	["BLIND", 1],
	["SEE_MOBS", 4],
	["SEE_OBJS", 8],
	["SEE_TURFS", 16],
	["SEE_SELF", 32],
	["SEE_INFRA", 64],
	["SEE_PIXELS", 256],
	["SEE_THRU", 512],
	["SEE_BLACKNESS", 1024],
	["MOB_PERSPECTIVE", 0],
	["EYE_PERSPECTIVE", 1],
	["EDGE_PERSPECTIVE", 2],
	["FLOAT_LAYER", -1],
	["AREA_LAYER", 1],
	["TURF_LAYER", 2],
	["OBJ_LAYER", 3],
	["MOB_LAYER", 4],
	["FLY_LAYER", 5],
	["EFFECTS_LAYER", 5000],
	["TOPDOWN_LAYER", 10000],
	["BACKGROUND_LAYER", 20000],
	["FLOAT_PLANE", -32767],
	["TOPDOWN_MAP", 0],
	["ISOMETRIC_MAP", 1],
	["SIDE_MAP", 2],
	["TILED_ICON_MAP", 32768],
	["TRUE", 1],
	["FALSE", 0],
	["MALE", "male"],
	["FEMALE", "female"],
	["NEUTER", "neuter"],
	["PLURAL", "plural"],
	["MOUSE_INACTIVE_POINTER", 0],
	["MOUSE_ACTIVE_POINTER", 1],
	["MOUSE_DRAG_POINTER", 3],
	["MOUSE_DROP_POINTER", 4],
	["MOUSE_ARROW_POINTER", 5],
	["MOUSE_CROSSHAIRS_POINTER", 6],
	["MOUSE_HAND_POINTER", 7],
	["MOUSE_LEFT_BUTTON", 1],
	["MOUSE_RIGHT_BUTTON", 2],
	["MOUSE_MIDDLE_BUTTON", 4],
	["MOUSE_CTRL_KEY", 8],
	["MOUSE_SHIFT_KEY", 16],
	["MOUSE_ALT_KEY", 32],
	["MS_WINDOWS", "MS Windows"],
	["SOUND_MUTE", 1],
	["SOUND_PAUSED", 2],
	["SOUND_STREAM", 4],
	["SOUND_UPDATE", 16],
	["BLEND_DEFAULT", 0],
	["BLEND_OVERLAY", 1],
	["BLEND_ADD", 2],
	["BLEND_SUBTRACT", 3],
	["BLEND_MULTIPLY", 4],
	["BLEND_INSET_OVERLAY", 5],
	["list_symptoms", null],
	["create_object_forms", null],
	["maploader", null],
	["devil_spells", null],
	["hum", null],
	["badass", null],
	["heal_target_typecache", null],
	["ratvarian_armor_typecache", null],
	["ratvarian_armor_typecache", null],
	["better_armor_typecache", null],
	["boss_items", null],
	["soldier_items", null],
	["inner", null],
	["outer", null],
	["spawn_forbidden", null],
	["hrefs", null],
	["edgeturf_south", null],
	["edgeturf_north", null],
	["edgeturf_west", null],
	["edgeturf_east", null],
	["northwest_corner", null],
	["southwest_corner", null],
	["northeast_corner", null],
	["southeast_corner", null],
	["generic_edge", null],
	["stringbro", null],
	["iconbro", null],
	["TYPES_SHORTCUTS", null],
	["emojis", null],
	["cap_expand", null],
	["cmo_expand", null],
	["hos_expand", null],
	["hop_expand", null],
	["rd_expand", null],
	["ce_expand", null],
	["qm_expand", null],
	["sec_expand", null],
	["engi_expand", null],
	["atmos_expand", null],
	["doc_expand", null],
	["mine_expand", null],
	["chef_expand", null],
	["borg_expand", null],
	["swarmerTypes", null],
	["swarmerTypes", null],
	["stun_words", null],
	["knockdown_words", null],
	["sleep_words", null],
	["vomit_words", null],
	["silence_words", null],
	["hallucinate_words", null],
	["wakeup_words", null],
	["heal_words", null],
	["hurt_words", null],
	["bleed_words", null],
	["burn_words", null],
	["hot_words", null],
	["cold_words", null],
	["repulse_words", null],
	["attract_words", null],
	["whoareyou_words", null],
	["saymyname_words", null],
	["knockknock_words", null],
	["statelaws_words", null],
	["move_words", null],
	["left_words", null],
	["right_words", null],
	["up_words", null],
	["down_words", null],
	["walk_words", null],
	["run_words", null],
	["helpintent_words", null],
	["disarmintent_words", null],
	["grabintent_words", null],
	["harmintent_words", null],
	["throwmode_words", null],
	["flip_words", null],
	["speak_words", null],
	["getup_words", null],
	["sit_words", null],
	["stand_words", null],
	["dance_words", null],
	["jump_words", null],
	["salute_words", null],
	["deathgasp_words", null],
	["clap_words", null],
	["honk_words", null],
	["multispin_words", null],
	["banned_edits", null],
	["lava_safeties_typecache", null],
	["chasm_safeties_typecache", null],
	["cookieoffset", null],
	["nicknames", null],
	["appearance_bro", null],
	["firstname", null],
	["whiteness", null],
	["alien_name_regex", null],
	["slime_name_regex", null],
	["hostile_machines", null],
	["blacklist_typecache", null],
	["edibles", null],
	["charged_overlay", null],
	["drained_overlay", null],
	["non_revealed_runes", null],
	["banned_spells", null],
	["fridges", null],
	["pipe_types", null],
	["cards_against_space", null],
	["charge_machines", null],
	["label2types", null],
	["dmmRegex", null],
	["trimQuotesRegex", null],
	["trimRegex", null],
	["blast_throw_epi", null], // stress-throw: set by an explosion just before it throws an item (the epicenter), taken by throw_at into the thrown thing
	["pipe_rebuild_defer", null], // stress2c: a list while a singularity pass is ripping pipes (the neighbours whose pipeline is rebuilt at the end of the pass), else null
	["floor_broken_states", null], // tg_js: one shared copy of each floor look list (read-only), not one per tile
	["floor_burnt_states", null],
	["plating_broken_states", null],
	["plating_burnt_states", null],
	["plasteel_burnt_states", null],
	["creative_fight_mode", null], // tg_js: Creative's mob fight mode, 1-3 (modules/creative/creative.ts); null counts as 2
	["creative_paused", null], // tg_js: Creative's whole-world pause is on (modules/creative/creative.ts)
	["creative_paused_label", null], // tg_js: the PAUSED label on every player's screen while it is on
	["creative_menus", null], // tg_js: Creative spawn and build menus (modules/creative/menus.ts)
	["creative_movers", null], // tg_js: Creative move tools (modules/creative/mover.ts)
]);

rt.globalInit(function (f: Frame) {
	const { T, P, subtract, fmt } = rt;
	rt.setGl("last_irc_status", 0); // code/world.dm:135
	rt.setGl("creative_menus", rt.list()); // tg_js: modules/creative/menus.ts
	rt.setGl("creative_movers", rt.list()); // tg_js: modules/creative/mover.ts
	rt.setGl("PRcounts", rt.list()); // code/world.dm:229
	rt.setGl("error_last_seen", rt.list()); // code/modules/error_handler/error_handler.dm:10
	rt.setGl("error_cooldown", rt.list()); // code/modules/error_handler/error_handler.dm:11
	rt.setGl("last_irc_status#2", 0); // code/modules/server_tools/server_tools.dm:41
	rt.setGl("spent", rt.list()); // code/controllers/subsystem/timer.dm:80
	rt.setGl("banned_gets", rt.list("autoadmin", "autoadmin_rank")); // code/controllers/configuration.dm:9
	rt.setGl("banned_edits", rt.list("cross_address", "cross_allowed", "autoadmin", "autoadmin_rank")); // code/controllers/configuration.dm:15
	rt.setGl("defend_phrases", rt.list("Defend me", "Come forth", "Assist me", "Protect me", "Give aid", "Help me")); // code/game/gamemodes/clock_cult/clock_mobs/clockwork_marauder.dm:378
	rt.setGl("return_phrases", rt.list("Return", "Return to me", "Your job is done", "You have served", "Come back", "Retreat")); // code/game/gamemodes/clock_cult/clock_mobs/clockwork_marauder.dm:379
	rt.setGl("create_object_html", null); // code/modules/admin/create_object.dm:2
	rt.setGl("record_id_num", 1001); // code/datums/datacore.dm:208
	rt.setGl("emote_list", rt.list()); // code/datums/emotes.dm:22
	rt.setGl("default_martial_art", rt.new_(f, T("/datum/martial_art"), [])); // code/datums/mind.dm:54
	rt.setGl("mania_messages", rt.list("Go nuts.", "Take a crack at crazy.", "Make a bid for insanity.", "Get kooky.", "Move towards mania.", "Become bewildered.", "Wax wild.", "Go round the bend.", "Land in lunacy.", "Try dementia.", "Strive to get a screw loose.", "Advance forward.", "Approach the transmitter.", "Touch the antennae.", "Move towards the mania motor.", "Come closer.", "Get over here already!", "Keep your eyes on the motor.")); // code/datums/status_effects/debuffs.dm:153
	rt.setGl("flee_messages", rt.list("Oh, NOW you flee.", "Get back here!", "If you were smarter, you'd come back.", "Only fools run.", "You'll be back.")); // code/datums/status_effects/debuffs.dm:156
	rt.setGl("turnoff_messages", rt.list("Why would they turn it-", "What are these idi-", "Fools, fools, all of-", "Are they trying to c-", "All this effort just f-")); // code/datums/status_effects/debuffs.dm:157
	rt.setGl("powerloss_messages", rt.alist(f, ["\"Oh, the id**ts di***t s***e en**** pow**...\"", 1, "\"D*dn't **ey mak* an **te***c*i*n le**?\"", 1, "\"The** f**ls for**t t* make a ***** *f-\"", 1, "\"No, *O, you **re so cl***-\"", 1, "You hear a yell of frustration, cut off by static.", 0])); // code/datums/status_effects/debuffs.dm:158
	rt.setGl("advance_cures", rt.list("sodiumchloride", "sugar", "orangejuice", "spaceacillin", "salglu_solution", "ethanol", "leporazine", "synaptizine", "lipolicide", "silver", "gold")); // code/datums/diseases/advance/advance.dm:37
	rt.setGl("possible_colors", rt.list("blue", "brown", "crimson", "cyan", "gold", "grey", "green", "magenta", "orange", "pink", "purple", "red", "silver", "violet", "white", "yellow")); // code/datums/wires/wires.dm:59
	rt.setGl("pointers", rt.list()); // code/game/communications.dm:276
	rt.setGl("neovgre_penalty", rt.list("Go to the station.", "Useless.", "Don't waste time.", "Pathetic.", "Wasteful.")); // code/game/gamemodes/clock_cult/clock_scripture.dm:38
	rt.setGl("inathneq_penalty", rt.list("Child, this is too far out!", "The barrier isn't thin enough for for me to help!", "Please, go to the station so I can assist you.", "Don't waste my Cogs on this...", "There isn't enough time to linger out here!")); // code/game/gamemodes/clock_cult/clock_scripture.dm:39
	rt.setGl("sevtug_penalty", rt.list("Fool! Get to the station and don't waste capacitors.", "You go this far out and expect help?", "The veil is too strong, idiot.", "How does the Justicar get anything done with servants like you?", "Oh, you love wasting time, don't you?")); // code/game/gamemodes/clock_cult/clock_scripture.dm:41
	rt.setGl("nezbere_penalty", rt.list("You disgrace our master's name with this endeavour.", "This is too far from the station to be a good base.", "This will take too long, friend.", "The barrier isn't weakened enough to make this practical.", "Don't waste alloy.")); // code/game/gamemodes/clock_cult/clock_scripture.dm:43
	rt.setGl("nzcrentr_penalty", rt.list("You'd be easy to hunt in that little hunk of metal.", "Boss says you need to get back to the beacon.", "Boss says I can kill you if you do this again.", "Sending you power is too difficult here.", "Boss says stop wasting time.")); // code/game/gamemodes/clock_cult/clock_scripture.dm:45
	rt.setGl("damage_heal_order", rt.list("brute", "fire", "oxy")); // code/game/gamemodes/clock_cult/clock_scriptures/scripture_scripts.dm:89
	rt.setGl("heal_finish_messages", rt.list("There, all mended!", "Try not to get too damaged.", "No more dents and scratches for you!", "Champions never die.", "All patched up.", "Ah, child, it's okay now.", "Pain is temporary.", "What you do for the Justiciar is eternal.", "Bear this for me.", "Be strong, child.", "Please, be careful!", "If you die, you will be remembered.")); // code/game/gamemodes/clock_cult/clock_scriptures/scripture_scripts.dm:90
	rt.setGl("nzcrentr_insults", rt.list("You're not very good at aiming.", "You hunt badly.", "What a waste of energy.", "Almost funny to watch.", "Boss says </span><span class='heavy_brass'>\"Click something, you idiot!\"</span><span class='nzcrentr'>.", "Stop wasting components if you can't aim.")); // code/game/gamemodes/clock_cult/clock_scriptures/scripture_scripts.dm:367
	rt.setGl("defaults", rt.list("No", "Yes")); // code/game/gamemodes/sandbox/airlock_maker.dm:36
	rt.setGl("pipenetwarnings", 10); // code/modules/atmospherics/machinery/datum_pipeline.dm:58
	rt.setGl("originals_recieved", rt.list()); // code/modules/cargo/exports/intel.dm:9
	rt.setGl("copies_recieved", rt.list()); // code/modules/cargo/exports/intel.dm:10
	rt.setGl("discoveredPlants", rt.list()); // code/modules/cargo/exports/seeds.dm:7
	rt.setGl("prefixespositive", rt.list("greater", "major", "blessed", "superior", "enpowered", "honed", "true", "glorious", "robust")); // code/modules/events/wizard/rpgloot.dm:79
	rt.setGl("prefixesnegative", rt.list("lesser", "minor", "blighted", "inferior", "enfeebled", "rusted", "unsteady", "tragic", "gimped")); // code/modules/events/wizard/rpgloot.dm:80
	rt.setGl("suffixes", rt.list("orc slaying", "elf slaying", "corgi slaying", "strength", "dexterity", "constitution", "intelligence", "wisdom", "charisma", "the forest", "the hills", "the plains", "the sea", "the sun", "the moon", "the void", "the world", "the fool", "many secrets", "many tales", "many colors", "rending", "sundering", "the night", "the day")); // code/modules/events/wizard/rpgloot.dm:81
	rt.setGl("chemical_mob_spawn_meancritters", rt.list()); // code/modules/reagents/chemistry/recipes.dm:25
	rt.setGl("chemical_mob_spawn_nicecritters", rt.list()); // code/modules/reagents/chemistry/recipes.dm:26
	rt.setGl("base_syllables", rt.list("h", "v", "c", "e", "g", "d", "r", "n", "h", "o", "p", "ra", "so", "at", "il", "ta", "gh", "sh", "ya", "te", "sh", "ol", "ma", "om", "ig", "ni", "in", "sha", "mir", "sas", "mah", "zar", "tok", "lyr", "nqa", "nap", "olt", "val", "qha", "fwe", "ath", "yro", "eth", "gal", "gib", "bar", "jin", "kla", "atu", "kal", "lig", "yoka", "drak", "loso", "arta", "weyh", "ines", "toth", "fara", "amar", "nyag", "eske", "reth", "dedo", "btoh", "nikt", "neth", "kanas", "garis", "uloft", "tarat", "khari", "thnor", "rekka", "ragga", "rfikk", "harfr", "andid", "ethra", "dedol", "totum", "ntrath", "keriam")); // code/modules/language/narsian.dm:10
	rt.setGl("random_speech_verbs", rt.list("clanks", "clinks", "clunks", "clangs")); // code/modules/language/ratvarian.dm:4
	rt.setGl("spooks", rt.list(rt.rsc("sound/hallucinations/growl1.ogg"), rt.rsc("sound/hallucinations/growl2.ogg"), rt.rsc("sound/hallucinations/growl3.ogg"), rt.rsc("sound/hallucinations/veryfar_noise.ogg"), rt.rsc("sound/hallucinations/wail.ogg"))); // code/modules/mob/living/carbon/human/species_types/zombies.dm:11
	rt.setGl("outlets", rt.list()); // code/modules/stock_market/articles.dm:33
	rt.setGl("default_tokens", rt.alist(f, ["buy", rt.list("buy!", "buy, buy, buy!", "get in now!", "ride the share value to the stars!"), "company", rt.list("company", "corporation", "conglomerate", "enterprise", "venture"), "complete", rt.list("complete", "total", "absolute", "incredible"), "country", rt.list("Space", "Argentina", "Hungary", "United States of America", "United Space", "Space Federation", "Nanotrasen", "The Wizard Federation", "United Kingdom", "Poland", "The Syndicate", "Australia", "Serbia", "The European Union", "The Illuminati", "The New World Order", "Eurasian Union", "Asian Union", "United Arab Emirates", "Arabian League", "United States of Africa", "Mars Federation", "Allied Colonies of Jupiter", "Saturn's Ring", "Fringe Republic of Formerly Planet Pluto"), "development", rt.list("development", "unfolding of events", "turn of events", "new shit"), "dip", rt.list("dip", "fall", "plunge", "decrease"), "excited", rt.list("excited", "euphoric", "exhilarated", "thrilled", "stimulated"), "expand_influence", rt.list("expands their influence over", "continues to dominate", "gains traction in", "rolls their new product line out in"), "failure", rt.list("failure", "meltdown", "breakdown", "crash", "defeat", "wreck"), "famous", rt.list("famous", "prominent", "leading", "renowned", "expert"), "hit_shelves", rt.list("hit the shelves", "appeared on the market", "came out", "was released"), "industry", rt.list("industry", "sector"), "industrial", rt.list("industrial"), "jobs", rt.list("workers"), "negative_outcome", rt.list("it's not leaving the shelves", "nobody seems to care", "it's a huge money sink", "they have already pulled all advertising and marketing support"), "neutral_outcome", rt.list("it's not lifting off as expected", "it's not selling according to expectations", "it's only generating enough profit to cover the marketing and manufacturing costs", "it does not look like it will become a massive success", "it's experiencing modest sales"), "positive_outcome", rt.list("it's already sold out", "it has already sold over one billion units", "suppliers cannot keep up with the wild demand", "several companies using this new technology are already reporting a projected increase in profits"), "resounding", rt.list("resounding", "tremendous", "total", "massive", "terrific", "colossal"), "rise", rt.list("rise", "increase", "fly off the positive side of the charts", "skyrocket", "lift off"), "sell", rt.list("sell!", "sell, sell, sell!", "bail!", "abandon ship!", "get out before it's too late!", "evacuate!", "withdraw!"), "signifying", rt.list("signifying", "indicating", "implying", "displaying", "suggesting"), "sneak_peek", rt.list("review", "sneak peek", "preview", "exclusive look"), "stock_market", rt.list("stock market", "stock exchange"), "stockholder", rt.list("stockholder", "shareholder"), "success", rt.list("success", "triumph", "victory"), "this_time", rt.list("this week", "last week", "this month", "yesterday", "today", "a few days ago")])); // code/modules/stock_market/articles.dm:34
	rt.setGl("humanoid_icon_cache", rt.list()); // code/__HELPERS/icons.dm:928
	rt.setGl("next_channel", 1); // code/game/sound.dm:91
	rt.setGl("bicon_cache", rt.list()); // code/modules/goonchat/browserOutput.dm:195
	rt.setGl("random_reagents", rt.list()); // code/modules/reagents/chemistry/holder.dm:764
	rt.setGl("space_gas", rt.new_(f, T("/datum/gas_mixture/immutable/space"), [])); // code/game/turfs/space/space.dm:15
	rt.setGl("icons_to_ignore_at_floor_init", rt.list("damaged1", "damaged2", "damaged3", "damaged4", "damaged5", "panelscorched", "floorscorched1", "floorscorched2", "platingdmg1", "platingdmg2", "platingdmg3", "plating", "light_on", "light_on_flicker1", "light_on_flicker2", "light_on_clicker3", "light_on_clicker4", "light_on_clicker5", "light_broken", "light_on_broken", "light_off", "wall_thermite", "grass", "sand", "asteroid", "asteroid_dug", "asteroid0", "asteroid1", "asteroid2", "asteroid3", "asteroid4", "asteroid5", "asteroid6", "asteroid7", "asteroid8", "asteroid9", "asteroid10", "asteroid11", "asteroid12", "basalt", "basalt_dug", "basalt0", "basalt1", "basalt2", "basalt3", "basalt4", "basalt5", "basalt6", "basalt7", "basalt8", "basalt9", "basalt10", "basalt11", "basalt12", "oldburning", "light-on-r", "light-on-y", "light-on-g", "light-on-b", "wood", "wood-broken", "carpetcorner", "carpetside", "carpet", "ironsand1", "ironsand2", "ironsand3", "ironsand4", "ironsand5", "ironsand6", "ironsand7", "ironsand8", "ironsand9", "ironsand10", "ironsand11", "ironsand12", "ironsand13", "ironsand14", "ironsand15")); // code/game/turfs/simulated/floor.dm:26
	rt.setGl("floor_broken_states", rt.list("damaged1", "damaged2", "damaged3", "damaged4", "damaged5"));
	rt.setGl("floor_burnt_states", rt.list());
	rt.setGl("plating_broken_states", rt.list("platingdmg1", "platingdmg2", "platingdmg3"));
	rt.setGl("plating_burnt_states", rt.list("panelscorched"));
	rt.setGl("plasteel_burnt_states", rt.list("floorscorched1", "floorscorched2"));
	rt.setGl("intercom_range_display_status", 0); // code/modules/admin/verbs/mapping.dm:125
	rt.setGl("cidcheck", rt.list()); // code/modules/client/client_procs.dm:496
	rt.setGl("tokens", rt.list()); // code/modules/client/client_procs.dm:497
	rt.setGl("cidcheck_failedckeys", rt.list()); // code/modules/client/client_procs.dm:498
	rt.setGl("cidcheck_spoofckeys", rt.list()); // code/modules/client/client_procs.dm:499
	rt.setGl("banned_edits#2", rt.list("step_x", "step_y", "step_size")); // code/game/atoms_movable.dm:39
	rt.setGl("careful_edits", rt.list("bound_x", "bound_y", "bound_width", "bound_height")); // code/game/atoms_movable.dm:40
	rt.setGl("dummy_lighting_corner", rt.new_(f, T("/datum/lighting_corner/dummy"), [])); // code/modules/lighting/lighting_object.dm:70
	rt.setGl("lefts", rt.alist(f, ["l", 1, "L", 1, "LEFT", 1, "left", 1])); // code/modules/mob/inventory.dm:56
	rt.setGl("rights", rt.alist(f, ["r", 1, "R", 1, "RIGHT", 1, "right", 1])); // code/modules/mob/inventory.dm:57
	rt.setGl("lefts#2", rt.alist(f, ["l", 1, "L", 1, "LEFT", 1, "left", 1])); // code/modules/mob/inventory.dm:78
	rt.setGl("rights#2", rt.alist(f, ["r", 1, "R", 1, "RIGHT", 1, "right", 1])); // code/modules/mob/inventory.dm:79
	rt.setGl("damage_heal_order#2", rt.list("brute", "fire", "tox", "oxy")); // code/game/gamemodes/clock_cult/clock_helpers/fabrication_helpers.dm:299
	rt.setGl("crit_allowed_modes", rt.alist(f, ["whisper", 1, "changeling", 1, "alientalk", 1])); // code/modules/mob/living/say.dm:73
	rt.setGl("unconscious_allowed_modes", rt.alist(f, ["changeling", 1, "alientalk", 1])); // code/modules/mob/living/say.dm:74
	rt.setGl("one_character_prefix", rt.alist(f, ["headset", 1, "robot", 1, "whisper", 1])); // code/modules/mob/living/say.dm:76
	rt.setGl("eavesdropping_modes", rt.alist(f, ["whisper", 1, "whispercrit", 1])); // code/modules/mob/living/say.dm:221
	rt.setGl("limb_icon_cache", rt.list()); // code/modules/mob/living/carbon/carbon_defines.dm:49
	rt.setGl("announcing_vox", 0); // code/modules/mob/living/silicon/ai/say.dm:89
	rt.setGl("slime_colours", rt.list("rainbow", "grey", "purple", "metal", "orange", "blue", "dark blue", "dark purple", "yellow", "silver", "pink", "red", "gold", "green", "adamantine", "oil", "light pink", "bluespace", "cerulean", "sepia", "black", "pyrite")); // code/modules/mob/living/simple_animal/slime/slime.dm:74
	rt.setGl("possible_true_names", rt.list("Servant", "Warden", "Serf", "Page", "Usher", "Knave", "Vassal", "Escort")); // code/game/gamemodes/clock_cult/clock_mobs/clockwork_marauder.dm:18
	rt.setGl("damage_heal_order#3", rt.list("oxy", "fire", "brute", "tox")); // code/game/gamemodes/clock_cult/clock_mobs/clockwork_marauder.dm:23
	rt.setGl("sharedWanted", rt.list(T("/turf/closed/mineral"), T("/turf/closed/wall"))); // code/modules/mob/living/simple_animal/hostile/megafauna/swarmer.dm:177
	rt.setGl("sharedIgnore", rt.list()); // code/modules/mob/living/simple_animal/hostile/megafauna/swarmer.dm:178
	rt.setGl("consumed_mobs", rt.list()); // code/modules/mob/living/simple_animal/hostile/giant_spider.dm:91
	rt.setGl("googly_eyes", rt.call(f, P("/proc/mutable_appearance"), null, [rt.rsc("icons/mob/mob.dmi"), "googly_eyes"])); // code/modules/mob/living/simple_animal/hostile/mimic.dm:103
	rt.setGl("mulebot_count", 0); // code/modules/mob/living/simple_animal/bot/mulebot.dm:59
	rt.setGl("freeze_item_icons", rt.list()); // code/__HELPERS/icons.dm:976
	rt.setGl("blacklisted_vars", rt.list("locs", "loc", "contents", "x", "y", "z")); // code/modules/clothing/chameleon.dm:421
	rt.setGl("multiverse", rt.list()); // code/game/gamemodes/wizard/artefact.dm:217
	rt.setGl("banned_books", rt.list(T("/obj/item/weapon/book/manual/random"), T("/obj/item/weapon/book/manual/nuclear"), T("/obj/item/weapon/book/manual/wiki"))); // code/modules/library/random_books.dm:3
	rt.setGl("warned", 0); // code/modules/paperwork/paperbin.dm:26
	rt.setGl("damaged_clothes_icons", rt.list()); // code/modules/clothing/clothing.dm:170
	rt.setGl("modes", rt.list("inclusive", "exclusive", "recognizer", "voice sensor")); // code/modules/assembly/voice.dm:15
	rt.setGl("non_simple_animals", rt.call(f, P("/proc/typecacheof"), null, [rt.list(T("/mob/living/carbon/monkey"), T("/mob/living/carbon/alien"))])); // code/modules/station_goals/dna_vault.dm:97
	rt.setGl("possible_answers", rt.list("It is certain", "It is decidedly so", "Without a doubt", "Yes definitely", "You may rely on it", "As I see it, yes", "Most likely", "Outlook good", "Yes", "Signs point to yes", "Reply hazy try again", "Ask again later", "Better not tell you now", "Cannot predict now", "Concentrate and ask again", "Don't count on it", "My reply is no", "My sources say no", "Outlook not so good", "Very doubtful")); // code/game/objects/items/eightball.dm:17
	rt.setGl("charge_items", rt.call(f, P("/proc/typecacheof"), null, [rt.list(T("/obj/item/weapon/stock_parts/cell"), T("/obj/item/weapon/gun/energy"))])); // code/game/objects/items/robot/robot_items.dm:157
	rt.setGl("damage_heal_order#4", rt.list("brute", "fire", "oxy")); // code/modules/projectiles/guns/energy/kinetic_accelerator.dm:407
	rt.setGl("damage_heal_order#5", rt.list("brute", "fire", "oxy")); // code/modules/mining/equipment/kinetic_crusher.dm:296
	rt.setGl("airlock_overlays", rt.list()); // code/game/machinery/doors/airlock.dm:99
	rt.setGl("dumb_rev_heads", rt.list()); // code/modules/mining/mine_items.dm:66
	rt.setGl("iconsetids", rt.list()); // code/modules/atmospherics/machinery/atmosmachinery.dm:30
	rt.setGl("pipeimages", rt.list()); // code/modules/atmospherics/machinery/atmosmachinery.dm:31
	rt.setGl("blacklisted_items", rt.call(f, P("/proc/typecacheof"), null, [rt.list(T("/obj/item/weapon/screwdriver"), T("/obj/item/weapon/crowbar"), T("/obj/item/weapon/wrench"), T("/obj/item/weapon/wirecutters"), T("/obj/item/device/multitool"), T("/obj/item/weapon/weldingtool"), T("/obj/item/weapon/reagent_containers/glass"), T("/obj/item/weapon/storage/part_replacer"))])); // code/modules/food_and_drinks/kitchen_machinery/deep_fryer.dm:21
	rt.setGl("brine_types", rt.list("salbutamol", "bicaridine", "corazone", "mimesbane")); // code/game/machinery/cloning.dm:41
	rt.setGl("zones", rt.list("r_arm", "l_arm", "r_leg", "l_leg")); // code/game/machinery/cloning.dm:455
	rt.setGl("songs", rt.list(rt.new_(f, T("/datum/track"), ["Engineering's Basic Beat", rt.rsc("sound/misc/disco.ogg"), 600, 5]), rt.new_(f, T("/datum/track"), ["Engineering's Domination Dance", rt.rsc("sound/misc/e1m1.ogg"), 950, 6]), rt.new_(f, T("/datum/track"), ["Engineering's Superiority Shimmy", rt.rsc("sound/misc/paradox.ogg"), 2400, 4]), rt.new_(f, T("/datum/track"), ["Engineering's Ultimate High-Energy Hustle", rt.rsc("sound/misc/superior.ogg"), 1770, 5]))); // code/game/machinery/dance_machine.dm:18
	rt.setGl("holopads", rt.list()); // code/game/machinery/hologram.dm:51
	rt.setGl("allowed_devices", rt.call(f, P("/proc/typecacheof"), null, [rt.list(T("/obj/item/weapon/gun/energy"), T("/obj/item/weapon/melee/baton"), T("/obj/item/ammo_box/magazine/recharge"), T("/obj/item/device/modular_computer"))])); // code/game/machinery/recharger.dm:11
	rt.setGl("valid_items", rt.list("helmet", "suit", "mask", "storage")); // code/game/machinery/suit_storage_unit.dm:380
	rt.setGl("allowed_items", rt.alist(f, [T("/obj/item/weapon/reagent_containers/food/snacks/grown/tomato"), "tomatojuice", T("/obj/item/weapon/reagent_containers/food/snacks/grown/carrot"), "carrotjuice", T("/obj/item/weapon/reagent_containers/food/snacks/grown/berries"), "berryjuice", T("/obj/item/weapon/reagent_containers/food/snacks/grown/grapes"), "grapejuice", T("/obj/item/weapon/reagent_containers/food/snacks/grown/grapes/green"), "grapejuice", T("/obj/item/weapon/reagent_containers/food/snacks/grown/banana"), "banana", T("/obj/item/weapon/reagent_containers/food/snacks/grown/potato"), "potato", T("/obj/item/weapon/reagent_containers/food/snacks/grown/citrus/lemon"), "lemonjuice", T("/obj/item/weapon/reagent_containers/food/snacks/grown/citrus/orange"), "orangejuice", T("/obj/item/weapon/reagent_containers/food/snacks/grown/citrus/lime"), "limejuice", T("/obj/item/weapon/reagent_containers/food/snacks/grown/watermelon"), "watermelonjuice", T("/obj/item/weapon/reagent_containers/food/snacks/watermelonslice"), "watermelonjuice", T("/obj/item/weapon/reagent_containers/food/snacks/grown/berries/poison"), "poisonberryjuice", T("/obj/item/weapon/reagent_containers/food/snacks/grown/pumpkin"), "pumpkinjuice", T("/obj/item/weapon/reagent_containers/food/snacks/grown/blumpkin"), "blumpkinjuice"])); // code/modules/food_and_drinks/kitchen_machinery/juicer.dm:15
	rt.setGl("blacklist", rt.call(f, P("/proc/typecacheof"), null, [rt.list(T("/obj/item/weapon/spellbook"))])); // code/modules/mob/living/simple_animal/hostile/megafauna/colossus.dm:284
	rt.setGl("blend_items", rt.alist(f, [T("/obj/item/stack/sheet/mineral/plasma"), rt.alist(f, ["plasma", 20]), T("/obj/item/stack/sheet/metal"), rt.alist(f, ["iron", 20]), T("/obj/item/stack/sheet/plasteel"), rt.alist(f, ["iron", 20, "plasma", 20]), T("/obj/item/stack/sheet/mineral/wood"), rt.alist(f, ["carbon", 20]), T("/obj/item/stack/sheet/glass"), rt.alist(f, ["silicon", 20]), T("/obj/item/stack/sheet/rglass"), rt.alist(f, ["silicon", 20, "iron", 20]), T("/obj/item/stack/sheet/mineral/uranium"), rt.alist(f, ["uranium", 20]), T("/obj/item/stack/sheet/mineral/bananium"), rt.alist(f, ["banana", 20]), T("/obj/item/stack/sheet/mineral/silver"), rt.alist(f, ["silver", 20]), T("/obj/item/stack/sheet/mineral/gold"), rt.alist(f, ["gold", 20]), T("/obj/item/stack/sheet/bluespace_crystal"), rt.alist(f, ["bluespace", 20]), T("/obj/item/weapon/ore/bluespace_crystal"), rt.alist(f, ["bluespace", 20]), T("/obj/item/weapon/grown/nettle/basic"), rt.alist(f, ["sacid", 0]), T("/obj/item/weapon/grown/nettle/death"), rt.alist(f, ["facid", 0, "sacid", 0]), T("/obj/item/weapon/grown/novaflower"), rt.alist(f, ["capsaicin", 0, "condensedcapsaicin", 0]), T("/obj/item/weapon/reagent_containers/food/snacks/grown/soybeans"), rt.alist(f, ["soymilk", 0]), T("/obj/item/weapon/reagent_containers/food/snacks/grown/tomato"), rt.alist(f, ["ketchup", 0]), T("/obj/item/weapon/reagent_containers/food/snacks/grown/wheat"), rt.alist(f, ["flour", -5]), T("/obj/item/weapon/reagent_containers/food/snacks/grown/oat"), rt.alist(f, ["flour", -5]), T("/obj/item/weapon/reagent_containers/food/snacks/grown/rice"), rt.alist(f, ["rice", -5]), T("/obj/item/weapon/reagent_containers/food/snacks/donut"), rt.alist(f, ["sprinkles", -2, "sugar", 1]), T("/obj/item/weapon/reagent_containers/food/snacks/grown/cherries"), rt.alist(f, ["cherryjelly", 0]), T("/obj/item/weapon/reagent_containers/food/snacks/grown/bluecherries"), rt.alist(f, ["bluecherryjelly", 0]), T("/obj/item/weapon/reagent_containers/food/snacks/egg"), rt.alist(f, ["eggyolk", -5]), T("/obj/item/weapon/reagent_containers/food/snacks/grown/coffee/robusta"), rt.alist(f, ["coffeepowder", 0, "morphine", 0]), T("/obj/item/weapon/reagent_containers/food/snacks/grown/coffee"), rt.alist(f, ["coffeepowder", 0]), T("/obj/item/weapon/reagent_containers/food/snacks/grown/tea/astra"), rt.alist(f, ["teapowder", 0, "salglu_solution", 0]), T("/obj/item/weapon/reagent_containers/food/snacks/grown/tea"), rt.alist(f, ["teapowder", 0]), T("/obj/item/slime_extract"), rt.list(), T("/obj/item/weapon/reagent_containers/pill"), rt.list(), T("/obj/item/weapon/reagent_containers/food"), rt.list(), T("/obj/item/weapon/reagent_containers/honeycomb"), rt.list(), T("/obj/item/toy/crayon"), rt.list()])); // code/modules/reagents/chemistry/machinery/reagentgrinder.dm:17
	rt.setGl("juice_items", rt.alist(f, [T("/obj/item/weapon/reagent_containers/food/snacks/grown/corn"), rt.alist(f, ["corn_starch", 0]), T("/obj/item/weapon/reagent_containers/food/snacks/grown/tomato"), rt.alist(f, ["tomatojuice", 0]), T("/obj/item/weapon/reagent_containers/food/snacks/grown/carrot"), rt.alist(f, ["carrotjuice", 0]), T("/obj/item/weapon/reagent_containers/food/snacks/grown/berries"), rt.alist(f, ["berryjuice", 0]), T("/obj/item/weapon/reagent_containers/food/snacks/grown/banana"), rt.alist(f, ["banana", 0]), T("/obj/item/weapon/reagent_containers/food/snacks/grown/potato"), rt.alist(f, ["potato", 0]), T("/obj/item/weapon/reagent_containers/food/snacks/grown/citrus/lemon"), rt.alist(f, ["lemonjuice", 0]), T("/obj/item/weapon/reagent_containers/food/snacks/grown/citrus/orange"), rt.alist(f, ["orangejuice", 0]), T("/obj/item/weapon/reagent_containers/food/snacks/grown/citrus/lime"), rt.alist(f, ["limejuice", 0]), T("/obj/item/weapon/reagent_containers/food/snacks/grown/watermelon"), rt.alist(f, ["watermelonjuice", 0]), T("/obj/item/weapon/reagent_containers/food/snacks/watermelonslice"), rt.alist(f, ["watermelonjuice", 0]), T("/obj/item/weapon/reagent_containers/food/snacks/grown/berries/poison"), rt.alist(f, ["poisonberryjuice", 0]), T("/obj/item/weapon/reagent_containers/food/snacks/grown/pumpkin"), rt.alist(f, ["pumpkinjuice", 0]), T("/obj/item/weapon/reagent_containers/food/snacks/grown/blumpkin"), rt.alist(f, ["blumpkinjuice", 0]), T("/obj/item/weapon/reagent_containers/food/snacks/grown/apple"), rt.alist(f, ["applejuice", 0]), T("/obj/item/weapon/reagent_containers/food/snacks/grown/grapes"), rt.alist(f, ["grapejuice", 0]), T("/obj/item/weapon/reagent_containers/food/snacks/grown/grapes/green"), rt.alist(f, ["grapejuice", 0])])); // code/modules/reagents/chemistry/machinery/reagentgrinder.dm:56
	rt.setGl("dried_items", rt.alist(f, [T("/obj/item/weapon/reagent_containers/food/snacks/grown/coffee/robusta"), rt.alist(f, ["coffeepowder", 0, "morphine", 0]), T("/obj/item/weapon/reagent_containers/food/snacks/grown/coffee"), rt.alist(f, ["coffeepowder", 0]), T("/obj/item/weapon/reagent_containers/food/snacks/grown/tea/astra"), rt.alist(f, ["teapowder", 0, "salglu_solution", 0]), T("/obj/item/weapon/reagent_containers/food/snacks/grown/tea"), rt.alist(f, ["teapowder", 0])])); // code/modules/reagents/chemistry/machinery/reagentgrinder.dm:76
	rt.setGl("blocked_overlay", rt.call(f, P("/proc/mutable_appearance"), null, [rt.rsc("icons/mob/screen_gen.dmi"), "blocked"])); // code/_onclick/hud/screen_objects.dm:137
	rt.setGl("damage_heal_order#6", rt.list("clone", "tox", "fire", "brute", "oxy")); // code/game/gamemodes/clock_cult/clock_effects/clock_sigils.dm:301
	rt.setGl("approved_passengers", rt.list()); // code/modules/shuttle/special.dm:220
	rt.setGl("blacklisted_turfs", rt.call(f, P("/proc/typecacheof"), null, [rt.list(T("/turf/open/space/transit"), T("/turf/open/chasm"), T("/turf/open/floor/plating/lava"))])); // code/game/objects/effects/effect_system/effects_foam.dm:21
	rt.setGl("slots#2", rt.list("uniform", "r_hand", "l_hand", "suit", "shoes", "gloves", "ears", "glasses", "mask", "head", "belt", "r_pocket", "l_pocket", "back", "id", "neck", "backpack_contents", "suit_store")); // code/game/gamemodes/changeling/changeling.dm:6
	rt.setGl("non_fakeattack_weapons", rt.list(T("/obj/item/weapon/gun/ballistic"), T("/obj/item/ammo_box/a357"), T("/obj/item/weapon/gun/energy/kinetic_accelerator/crossbow"), T("/obj/item/weapon/melee/energy/sword/saber"), T("/obj/item/weapon/storage/box/syndicate"), T("/obj/item/weapon/storage/box/emps"), T("/obj/item/weapon/cartridge/virus/syndicate"), T("/obj/item/clothing/under/chameleon"), T("/obj/item/clothing/shoes/chameleon"), T("/obj/item/weapon/card/id/syndicate"), T("/obj/item/clothing/mask/chameleon"), T("/obj/item/clothing/glasses/thermal"), T("/obj/item/device/chameleon"), T("/obj/item/weapon/card/emag"), T("/obj/item/weapon/grenade/plastic/x4"), T("/obj/item/weapon/storage/toolbox/syndicate"), T("/obj/item/weapon/aiModule"), T("/obj/item/device/radio/headset/syndicate"), T("/obj/item/weapon/grenade/plastic/c4"), T("/obj/item/device/powersink"), T("/obj/item/weapon/storage/box/syndie_kit"), T("/obj/item/toy/syndicateballoon"), T("/obj/item/weapon/gun/energy/laser/captain"), T("/obj/item/weapon/hand_tele"), T("/obj/item/weapon/construction/rcd"), T("/obj/item/weapon/tank/jetpack"), T("/obj/item/clothing/under/rank/captain"), T("/obj/item/device/aicard"), T("/obj/item/clothing/shoes/magboots"), T("/obj/item/areaeditor/blueprints"), T("/obj/item/weapon/disk/nuclear"), T("/obj/item/clothing/suit/space/nasavoid"), T("/obj/item/weapon/tank"))); // code/modules/flufftext/Hallucination.dm:503
	rt.setGl("rage_messages", rt.list("...", "Disgusting.", "Die.", "Foul.", "Worthless.", "Mortal.", "Unfit.", "Weak.", "Fragile.", "Useless.", "Leave my sight!")); // code/game/gamemodes/clock_cult/clock_structures/interdiction_lens.dm:20
	rt.setGl("component_refund", rt.alist(f, ["vanguard_cogwheel", 2, "geis_capacitor", 1, "replicant_alloy", 1])); // code/game/gamemodes/clock_cult/clock_structures/prolonging_prism.dm:18
	rt.setGl("hex_states", rt.list("prismhex1", "prismhex2", "prismhex3", "prismhex4", "prismhex5", "prismhex6", "prismhex7")); // code/game/gamemodes/clock_cult/clock_structures/prolonging_prism.dm:123
	rt.setGl("daemon_glow", rt.call(f, P("/proc/mutable_appearance"), null, [rt.rsc("icons/obj/clockwork_objects.dmi"), "tinkerglow"])); // code/game/gamemodes/clock_cult/clock_structures/tinkerers_daemon.dm:17
	rt.setGl("component_glow", rt.call(f, P("/proc/mutable_appearance"), null, [rt.rsc("icons/obj/clockwork_objects.dmi"), "t_random_component"])); // code/game/gamemodes/clock_cult/clock_structures/tinkerers_daemon.dm:18
	rt.setGl("blacklisted_pylon_turfs", rt.call(f, P("/proc/typecacheof"), null, [rt.list(T("/turf/closed"), T("/turf/open/floor/engine/cult"), T("/turf/open/space"), T("/turf/open/floor/plating/lava"), T("/turf/open/chasm"))])); // code/game/gamemodes/cult/cult_structures.dm:174
	rt.setGl("injected_reagents", rt.list("corazone")); // code/game/gamemodes/miniantags/abduction/abduction_gear.dm:662
	rt.setGl("torn", rt.call(f, P("/proc/mutable_appearance"), null, [null, rt.rsc("icons/obj/smooth_structures/paperframes.dmi"), "icon_state", "torn", "layer", 3.1000001], rt.Args.Named)); // code/game/objects/structures/window.dm:624
	rt.setGl("paper", rt.call(f, P("/proc/mutable_appearance"), null, [null, rt.rsc("icons/obj/smooth_structures/paperframes.dmi"), "icon_state", "paper", "layer", 3.1000001], rt.Args.Named)); // code/game/objects/structures/window.dm:625
	rt.setGl("nest_overlay", rt.call(f, P("/proc/mutable_appearance"), null, [rt.rsc("icons/mob/alien.dmi"), "nestoverlay", 3.8])); // code/game/objects/structures/beds_chairs/alien_nest.dm:15
	rt.setGl("possible_upgrades", rt.call(f, P("/proc/typecacheof"), null, [rt.list(T("/obj/item/device/assembly/prox_sensor"), T("/obj/item/stack/sheet/mineral/plasma"), T("/obj/item/device/analyzer"))])); // code/game/machinery/camera/camera_assembly.dm:18
	rt.setGl("blacklisted_glowshroom_turfs", rt.call(f, P("/proc/typecacheof"), null, [rt.list(T("/turf/open/floor/plating/lava"), T("/turf/open/floor/plating/beach/water"))])); // code/game/objects/effects/glowshroom.dm:19
	rt.setGl("rotations", rt.alist(f, [fmt("＀", [1]), rt.alist(f, [fmt("＀", [2]), 8, fmt("＀", [4]), 1]), fmt("＀", [4]), rt.alist(f, [fmt("＀", [2]), 4, fmt("＀", [8]), 1]), fmt("＀", [2]), rt.alist(f, [fmt("＀", [1]), 4, fmt("＀", [8]), 2]), fmt("＀", [8]), rt.alist(f, [fmt("＀", [1]), 8, fmt("＀", [4]), 2])])); // code/game/objects/structures/reflector.dm:144
	rt.setGl("double_rotations", rt.alist(f, [fmt("＀", [1]), rt.alist(f, [fmt("＀", [1]), 8, fmt("＀", [4]), 2, fmt("＀", [2]), 4, fmt("＀", [8]), 1]), fmt("＀", [4]), rt.alist(f, [fmt("＀", [1]), 4, fmt("＀", [8]), 2, fmt("＀", [2]), 8, fmt("＀", [4]), 1]), fmt("＀", [2]), rt.alist(f, [fmt("＀", [1]), 4, fmt("＀", [8]), 2, fmt("＀", [2]), 8, fmt("＀", [4]), 1]), fmt("＀", [8]), rt.alist(f, [fmt("＀", [1]), 8, fmt("＀", [4]), 2, fmt("＀", [2]), 4, fmt("＀", [8]), 1])])); // code/game/objects/structures/reflector.dm:167
	rt.setGl("box_rotations", rt.alist(f, [fmt("＀", [1]), rt.alist(f, [fmt("＀", [2]), 1, fmt("＀", [4]), 1, fmt("＀", [8]), 1, fmt("＀", [1]), 1]), fmt("＀", [4]), rt.alist(f, [fmt("＀", [2]), 4, fmt("＀", [4]), 4, fmt("＀", [8]), 4, fmt("＀", [1]), 4]), fmt("＀", [2]), rt.alist(f, [fmt("＀", [2]), 2, fmt("＀", [4]), 2, fmt("＀", [8]), 2, fmt("＀", [1]), 2]), fmt("＀", [8]), rt.alist(f, [fmt("＀", [2]), 8, fmt("＀", [4]), 8, fmt("＀", [8]), 8, fmt("＀", [1]), 8])])); // code/game/objects/structures/reflector.dm:190
	rt.setGl("bike_music", rt.list(rt.rsc("sound/misc/bike1.mid"), rt.rsc("sound/misc/bike2.mid"), rt.rsc("sound/misc/bike3.mid"))); // code/modules/vehicles/bicycle.dm:7
	rt.setGl("Master", rt.new_(f, T("/datum/controller/master"), [])); // code/controllers/master.dm:11
	rt.setGl("modelCache", rt.list()); // code/modules/mapping/reader.dm:16
	rt.setGl("list_symptoms", subtract(rt.call(f, P("/proc/typesof"), null, [T("/datum/symptom")]), T("/datum/symptom"))); // code/controllers/subsystem/disease.dm:12
	rt.setGl("create_object_forms", rt.list(T("/obj"), T("/obj/structure"), T("/obj/machinery"), T("/obj/effect"), T("/obj/item"), T("/obj/item/clothing"), T("/obj/item/stack"), T("/obj/item/device"), T("/obj/item/weapon"), T("/obj/item/weapon/reagent_containers"), T("/obj/item/weapon/gun"))); // code/modules/admin/create_object.dm:12
	rt.setGl("maploader", rt.new_(f, T("/dmm_suite"), [])); // code/modules/mapping/map_template.dm:7
	rt.setGl("devil_spells", rt.call(f, P("/proc/typecacheof"), null, [rt.list(T("/obj/effect/proc_holder/spell/aimed/fireball/hellish"), T("/obj/effect/proc_holder/spell/targeted/conjure_item/summon_pitchfork"), T("/obj/effect/proc_holder/spell/targeted/conjure_item/summon_pitchfork/greater"), T("/obj/effect/proc_holder/spell/targeted/conjure_item/summon_pitchfork/ascended"), T("/obj/effect/proc_holder/spell/targeted/infernal_jaunt"), T("/obj/effect/proc_holder/spell/targeted/sintouch"), T("/obj/effect/proc_holder/spell/targeted/sintouch/ascended"), T("/obj/effect/proc_holder/spell/targeted/summon_contract"), T("/obj/effect/proc_holder/spell/targeted/conjure_item/violin"), T("/obj/effect/proc_holder/spell/targeted/summon_dancefloor"))])); // code/datums/antagonists/devil.dm:98
	rt.setGl("hum", rt.call(f, P("/proc/get_sfx"), null, [rt.rsc("sound/effects/screech.ogg")])); // code/datums/status_effects/debuffs.dm:214
	rt.setGl("badass", rt.call(f, P("/proc/icon"), null, [rt.rsc("icons/badass.dmi"), "badass"])); // code/game/gamemodes/traitor/traitor.dm:126
	rt.setGl("heal_target_typecache", rt.call(f, P("/proc/typecacheof"), null, [rt.list(T("/obj/structure/destructible/clockwork"), T("/obj/machinery/door/airlock/clockwork"), T("/obj/machinery/door/window/clockwork"), T("/obj/structure/window/reinforced/clockwork"), T("/obj/structure/table/reinforced/brass"))])); // code/game/gamemodes/clock_cult/clock_scriptures/scripture_scripts.dm:93
	rt.setGl("ratvarian_armor_typecache", rt.call(f, P("/proc/typecacheof"), null, [rt.list(T("/obj/item/clothing/suit/armor/clockwork"), T("/obj/item/clothing/head/helmet/clockwork"), T("/obj/item/clothing/gloves/clockwork"), T("/obj/item/clothing/shoes/clockwork"))])); // code/game/gamemodes/clock_cult/clock_scriptures/scripture_scripts.dm:99
	rt.setGl("ratvarian_armor_typecache#2", rt.call(f, P("/proc/typecacheof"), null, [rt.list(T("/obj/item/clothing/suit/armor/clockwork"), T("/obj/item/clothing/head/helmet/clockwork"), T("/obj/item/clothing/gloves/clockwork"), T("/obj/item/clothing/shoes/clockwork"))])); // code/game/gamemodes/clock_cult/clock_scriptures/scripture_applications.dm:44
	rt.setGl("better_armor_typecache", rt.call(f, P("/proc/typecacheof"), null, [rt.list(T("/obj/item/clothing/suit/space"), T("/obj/item/clothing/head/helmet/space"), T("/obj/item/clothing/shoes/magboots"))])); // code/game/gamemodes/clock_cult/clock_scriptures/scripture_applications.dm:49
	rt.setGl("boss_items", rt.list(T("/datum/gang_item/function/gang_ping"), T("/datum/gang_item/function/recall"), T("/datum/gang_item/clothing/under"), T("/datum/gang_item/clothing/suit"), T("/datum/gang_item/clothing/hat"), T("/datum/gang_item/clothing/neck"), T("/datum/gang_item/clothing/shoes"), T("/datum/gang_item/clothing/mask"), T("/datum/gang_item/clothing/hands"), T("/datum/gang_item/clothing/belt"), T("/datum/gang_item/weapon/shuriken"), T("/datum/gang_item/weapon/switchblade"), T("/datum/gang_item/weapon/improvised"), T("/datum/gang_item/weapon/ammo/improvised_ammo"), T("/datum/gang_item/weapon/surplus"), T("/datum/gang_item/weapon/ammo/surplus_ammo"), T("/datum/gang_item/weapon/pistol"), T("/datum/gang_item/weapon/ammo/pistol_ammo"), T("/datum/gang_item/weapon/sniper"), T("/datum/gang_item/weapon/ammo/sniper_ammo"), T("/datum/gang_item/weapon/machinegun"), T("/datum/gang_item/weapon/uzi"), T("/datum/gang_item/weapon/ammo/uzi_ammo"), T("/datum/gang_item/equipment/sharpener"), T("/datum/gang_item/equipment/spraycan"), T("/datum/gang_item/equipment/emp"), T("/datum/gang_item/equipment/c4"), T("/datum/gang_item/equipment/frag"), T("/datum/gang_item/equipment/stimpack"), T("/datum/gang_item/equipment/implant_breaker"), T("/datum/gang_item/equipment/wetwork_boots"), T("/datum/gang_item/equipment/pen"), T("/datum/gang_item/equipment/dominator"))); // code/game/gamemodes/gang/gang_datum.dm:29
	rt.setGl("soldier_items", rt.list(T("/datum/gang_item/clothing/under"), T("/datum/gang_item/clothing/suit"), T("/datum/gang_item/clothing/hat"), T("/datum/gang_item/clothing/neck"), T("/datum/gang_item/clothing/shoes"), T("/datum/gang_item/clothing/mask"), T("/datum/gang_item/clothing/hands"), T("/datum/gang_item/clothing/belt"), T("/datum/gang_item/weapon/shuriken"), T("/datum/gang_item/weapon/switchblade"), T("/datum/gang_item/weapon/improvised"), T("/datum/gang_item/weapon/ammo/improvised_ammo"), T("/datum/gang_item/weapon/surplus"), T("/datum/gang_item/weapon/ammo/surplus_ammo"), T("/datum/gang_item/weapon/pistol"), T("/datum/gang_item/weapon/ammo/pistol_ammo"), T("/datum/gang_item/weapon/sniper"), T("/datum/gang_item/weapon/ammo/sniper_ammo"), T("/datum/gang_item/weapon/machinegun"), T("/datum/gang_item/weapon/uzi"), T("/datum/gang_item/weapon/ammo/uzi_ammo"), T("/datum/gang_item/equipment/sharpener"), T("/datum/gang_item/equipment/spraycan"), T("/datum/gang_item/equipment/emp"), T("/datum/gang_item/equipment/c4"), T("/datum/gang_item/equipment/frag"), T("/datum/gang_item/equipment/stimpack"), T("/datum/gang_item/equipment/implant_breaker"), T("/datum/gang_item/equipment/wetwork_boots"))); // code/game/gamemodes/gang/gang_datum.dm:69
	rt.setGl("inner", null); // code/game/gamemodes/gang/gang_datum.dm:263
	rt.setGl("outer", null); // code/game/gamemodes/gang/gang_datum.dm:264
	rt.setGl("spawn_forbidden", rt.list(T("/obj/item/tk_grab"), T("/obj/item/weapon/implant"), T("/obj/item/assembly"), T("/obj/item/device/onetankbomb"), T("/obj/item/radio"), T("/obj/item/device/pda/ai"), T("/obj/item/device/uplink"), T("/obj/item/smallDelivery"), T("/obj/item/projectile"), T("/obj/item/borg/sight"), T("/obj/item/borg/stun"), T("/obj/item/weapon/robot_module"))); // code/game/gamemodes/sandbox/h_sandbox.dm:28
	rt.setGl("hrefs", rt.alist(f, [null, "Space Gear", "Suit Up (Space Travel Gear)", "hsbsuit", "Spawn Gas Mask", fmt("hsbspawn&path=＀", [T("/obj/item/clothing/mask/gas")]), "Spawn Emergency Air Tank", fmt("hsbspawn&path=＀", [T("/obj/item/weapon/tank/internals/emergency_oxygen/double")]), null, "Standard Tools", "Spawn Flashlight", fmt("hsbspawn&path=＀", [T("/obj/item/device/flashlight")]), "Spawn Toolbox", fmt("hsbspawn&path=＀", [T("/obj/item/weapon/storage/toolbox/mechanical")]), "Spawn Light Replacer", fmt("hsbspawn&path=＀", [T("/obj/item/device/lightreplacer")]), "Spawn Medical Kit", fmt("hsbspawn&path=＀", [T("/obj/item/weapon/storage/firstaid/regular")]), "Spawn All-Access ID", "hsbaaid", null, "Building Supplies", "Spawn 50 Wood", "hsbwood", "Spawn 50 Metal", "hsbmetal", "Spawn 50 Plasteel", "hsbplasteel", "Spawn 50 Reinforced Glass", "hsbrglass", "Spawn 50 Glass", "hsbglass", "Spawn Full Cable Coil", fmt("hsbspawn&path=＀", [T("/obj/item/stack/cable_coil")]), "Spawn Hyper Capacity Power Cell", fmt("hsbspawn&path=＀", [T("/obj/item/weapon/stock_parts/cell/hyper")]), "Spawn Inf. Capacity Power Cell", fmt("hsbspawn&path=＀", [T("/obj/item/weapon/stock_parts/cell/infinite")]), "Spawn Rapid Construction Device", "hsbrcd", "Spawn RCD Ammo", fmt("hsb_safespawn&path=＀", [T("/obj/item/weapon/rcd_ammo")]), "Spawn Airlock", "hsbairlock", null, "Miscellaneous", "Spawn Air Scrubber", "hsbscrubber", "Spawn Welding Fuel Tank", fmt("hsbspawn&path=＀", [T("/obj/structure/reagent_dispensers/fueltank")]), "Spawn Water Tank", fmt("hsbspawn&path=＀", [T("/obj/structure/reagent_dispensers/watertank")]), null, "Bots", "Spawn Cleanbot", fmt("hsbspawn&path=＀", [T("/mob/living/simple_animal/bot/cleanbot")]), "Spawn Floorbot", fmt("hsbspawn&path=＀", [T("/mob/living/simple_animal/bot/floorbot")]), "Spawn Medbot", fmt("hsbspawn&path=＀", [T("/mob/living/simple_animal/bot/medbot")]), null, "Canisters", "Spawn O2 Canister", fmt("hsbspawn&path=＀", [T("/obj/machinery/portable_atmospherics/canister/oxygen")]), "Spawn Air Canister", fmt("hsbspawn&path=＀", [T("/obj/machinery/portable_atmospherics/canister/air")])])); // code/game/gamemodes/sandbox/h_sandbox.dm:35
	rt.setGl("edgeturf_south", rt.call(f, P("/proc/image"), null, [null, rt.rsc("icons/effects/fields.dmi"), "icon_state", "projectile_dampen_south"], rt.Args.Named)); // code/modules/fields/peaceborg_dampener.dm:9
	rt.setGl("edgeturf_north", rt.call(f, P("/proc/image"), null, [null, rt.rsc("icons/effects/fields.dmi"), "icon_state", "projectile_dampen_north"], rt.Args.Named)); // code/modules/fields/peaceborg_dampener.dm:10
	rt.setGl("edgeturf_west", rt.call(f, P("/proc/image"), null, [null, rt.rsc("icons/effects/fields.dmi"), "icon_state", "projectile_dampen_west"], rt.Args.Named)); // code/modules/fields/peaceborg_dampener.dm:11
	rt.setGl("edgeturf_east", rt.call(f, P("/proc/image"), null, [null, rt.rsc("icons/effects/fields.dmi"), "icon_state", "projectile_dampen_east"], rt.Args.Named)); // code/modules/fields/peaceborg_dampener.dm:12
	rt.setGl("northwest_corner", rt.call(f, P("/proc/image"), null, [null, rt.rsc("icons/effects/fields.dmi"), "icon_state", "projectile_dampen_northwest"], rt.Args.Named)); // code/modules/fields/peaceborg_dampener.dm:13
	rt.setGl("southwest_corner", rt.call(f, P("/proc/image"), null, [null, rt.rsc("icons/effects/fields.dmi"), "icon_state", "projectile_dampen_southwest"], rt.Args.Named)); // code/modules/fields/peaceborg_dampener.dm:14
	rt.setGl("northeast_corner", rt.call(f, P("/proc/image"), null, [null, rt.rsc("icons/effects/fields.dmi"), "icon_state", "projectile_dampen_northeast"], rt.Args.Named)); // code/modules/fields/peaceborg_dampener.dm:15
	rt.setGl("southeast_corner", rt.call(f, P("/proc/image"), null, [null, rt.rsc("icons/effects/fields.dmi"), "icon_state", "projectile_dampen_southeast"], rt.Args.Named)); // code/modules/fields/peaceborg_dampener.dm:16
	rt.setGl("generic_edge", rt.call(f, P("/proc/image"), null, [null, rt.rsc("icons/effects/fields.dmi"), "icon_state", "projectile_dampen_generic"], rt.Args.Named)); // code/modules/fields/peaceborg_dampener.dm:17
	rt.setGl("stringbro", rt.new_(f, T("/image"), [])); // code/controllers/subsystem/processing/overlays.dm:58
	rt.setGl("iconbro", rt.new_(f, T("/image"), [])); // code/controllers/subsystem/processing/overlays.dm:75
	rt.setGl("TYPES_SHORTCUTS", rt.alist(f, [T("/obj/effect/decal/cleanable"), "CLEANABLE", T("/obj/item/device/radio/headset"), "HEADSET", T("/obj/item/clothing/head/helmet/space"), "SPESSHELMET", T("/obj/item/weapon/book/manual"), "MANUAL", T("/obj/item/weapon/reagent_containers/food/drinks"), "DRINK", T("/obj/item/weapon/reagent_containers/food"), "FOOD", T("/obj/item/weapon/reagent_containers"), "REAGENT_CONTAINERS", T("/obj/item/weapon"), "WEAPON", T("/obj/machinery/atmospherics"), "ATMOS_MECH", T("/obj/machinery/portable_atmospherics"), "PORT_ATMOS", T("/obj/item/mecha_parts/mecha_equipment/weapon/ballistic/missile_rack"), "MECHA_MISSILE_RACK", T("/obj/item/mecha_parts/mecha_equipment"), "MECHA_EQUIP", T("/obj/item/organ"), "ORGAN", T("/obj/item"), "ITEM", T("/obj/machinery"), "MACHINERY", T("/obj/effect"), "EFFECT", T("/obj"), "O", T("/datum"), "D", T("/turf/open"), "OPEN", T("/turf/closed"), "CLOSED", T("/turf"), "T", T("/mob/living/carbon"), "CARBON", T("/mob/living/simple_animal"), "SIMPLE", T("/mob/living"), "LIVING", T("/mob"), "M"])); // code/modules/admin/verbs/debug.dm:351
	rt.setGl("emojis", rt.call(f, P("/proc/icon_states"), null, [rt.call(f, P("/proc/icon"), null, [rt.rsc("icons/emoji.dmi")])])); // code/modules/emoji/emoji_parse.dm:5
	rt.setGl("cap_expand", rt.new_(f, T("/regex"), ["cap(?!tain)"])); // code/modules/jobs/jobs.dm:79
	rt.setGl("cmo_expand", rt.new_(f, T("/regex"), ["cmo"])); // code/modules/jobs/jobs.dm:80
	rt.setGl("hos_expand", rt.new_(f, T("/regex"), ["hos"])); // code/modules/jobs/jobs.dm:81
	rt.setGl("hop_expand", rt.new_(f, T("/regex"), ["hop"])); // code/modules/jobs/jobs.dm:82
	rt.setGl("rd_expand", rt.new_(f, T("/regex"), ["rd"])); // code/modules/jobs/jobs.dm:83
	rt.setGl("ce_expand", rt.new_(f, T("/regex"), ["ce"])); // code/modules/jobs/jobs.dm:84
	rt.setGl("qm_expand", rt.new_(f, T("/regex"), ["qm"])); // code/modules/jobs/jobs.dm:85
	rt.setGl("sec_expand", rt.new_(f, T("/regex"), ["(?<!security )officer"])); // code/modules/jobs/jobs.dm:86
	rt.setGl("engi_expand", rt.new_(f, T("/regex"), ["(?<!station )engineer"])); // code/modules/jobs/jobs.dm:87
	rt.setGl("atmos_expand", rt.new_(f, T("/regex"), ["atmos tech"])); // code/modules/jobs/jobs.dm:88
	rt.setGl("doc_expand", rt.new_(f, T("/regex"), ["(?<!medical )doctor|medic(?!al)"])); // code/modules/jobs/jobs.dm:89
	rt.setGl("mine_expand", rt.new_(f, T("/regex"), ["(?<!shaft )miner"])); // code/modules/jobs/jobs.dm:90
	rt.setGl("chef_expand", rt.new_(f, T("/regex"), ["chef"])); // code/modules/jobs/jobs.dm:91
	rt.setGl("borg_expand", rt.new_(f, T("/regex"), ["(?<!cy)borg"])); // code/modules/jobs/jobs.dm:92
	rt.setGl("swarmerTypes", subtract(rt.call(f, P("/proc/typesof"), null, [T("/mob/living/simple_animal/hostile/swarmer/ai")]), T("/mob/living/simple_animal/hostile/swarmer/ai"))); // code/modules/mob/living/simple_animal/hostile/megafauna/swarmer.dm:28
	rt.setGl("swarmerTypes#2", subtract(rt.call(f, P("/proc/typesof"), null, [T("/mob/living/simple_animal/hostile/swarmer/ai")]), T("/mob/living/simple_animal/hostile/swarmer/ai"))); // code/modules/mob/living/simple_animal/hostile/megafauna/swarmer.dm:38
	rt.setGl("stun_words", rt.call(f, P("/proc/regex"), null, ["stop|wait|stand still|hold on|halt"])); // code/modules/surgery/organs/vocal_cords.dm:212
	rt.setGl("knockdown_words", rt.call(f, P("/proc/regex"), null, ["drop|fall|trip|knockdown"])); // code/modules/surgery/organs/vocal_cords.dm:213
	rt.setGl("sleep_words", rt.call(f, P("/proc/regex"), null, ["sleep|slumber|rest"])); // code/modules/surgery/organs/vocal_cords.dm:214
	rt.setGl("vomit_words", rt.call(f, P("/proc/regex"), null, ["vomit|throw up"])); // code/modules/surgery/organs/vocal_cords.dm:215
	rt.setGl("silence_words", rt.call(f, P("/proc/regex"), null, ["shut up|silence|ssh|quiet|hush"])); // code/modules/surgery/organs/vocal_cords.dm:216
	rt.setGl("hallucinate_words", rt.call(f, P("/proc/regex"), null, ["see the truth|hallucinate"])); // code/modules/surgery/organs/vocal_cords.dm:217
	rt.setGl("wakeup_words", rt.call(f, P("/proc/regex"), null, ["wake up|awaken"])); // code/modules/surgery/organs/vocal_cords.dm:218
	rt.setGl("heal_words", rt.call(f, P("/proc/regex"), null, ["live|heal|survive|mend|heroes never die"])); // code/modules/surgery/organs/vocal_cords.dm:219
	rt.setGl("hurt_words", rt.call(f, P("/proc/regex"), null, ["die|suffer|hurt|pain"])); // code/modules/surgery/organs/vocal_cords.dm:220
	rt.setGl("bleed_words", rt.call(f, P("/proc/regex"), null, ["bleed|there will be blood"])); // code/modules/surgery/organs/vocal_cords.dm:221
	rt.setGl("burn_words", rt.call(f, P("/proc/regex"), null, ["burn|ignite"])); // code/modules/surgery/organs/vocal_cords.dm:222
	rt.setGl("hot_words", rt.call(f, P("/proc/regex"), null, ["heat|hot|hell"])); // code/modules/surgery/organs/vocal_cords.dm:223
	rt.setGl("cold_words", rt.call(f, P("/proc/regex"), null, ["cold|cool down|chill|freeze"])); // code/modules/surgery/organs/vocal_cords.dm:224
	rt.setGl("repulse_words", rt.call(f, P("/proc/regex"), null, ["shoo|go away|leave me alone|begone|flee|fus ro dah|get away|repulse"])); // code/modules/surgery/organs/vocal_cords.dm:225
	rt.setGl("attract_words", rt.call(f, P("/proc/regex"), null, ["come here|come to me|get over here|attract"])); // code/modules/surgery/organs/vocal_cords.dm:226
	rt.setGl("whoareyou_words", rt.call(f, P("/proc/regex"), null, ["who are you|say your name|state your name|identify"])); // code/modules/surgery/organs/vocal_cords.dm:227
	rt.setGl("saymyname_words", rt.call(f, P("/proc/regex"), null, ["say my name|who am i|whoami"])); // code/modules/surgery/organs/vocal_cords.dm:228
	rt.setGl("knockknock_words", rt.call(f, P("/proc/regex"), null, ["knock knock"])); // code/modules/surgery/organs/vocal_cords.dm:229
	rt.setGl("statelaws_words", rt.call(f, P("/proc/regex"), null, ["state laws|state your laws"])); // code/modules/surgery/organs/vocal_cords.dm:230
	rt.setGl("move_words", rt.call(f, P("/proc/regex"), null, ["move|walk"])); // code/modules/surgery/organs/vocal_cords.dm:231
	rt.setGl("left_words", rt.call(f, P("/proc/regex"), null, ["left|west|port"])); // code/modules/surgery/organs/vocal_cords.dm:232
	rt.setGl("right_words", rt.call(f, P("/proc/regex"), null, ["right|east|starboard"])); // code/modules/surgery/organs/vocal_cords.dm:233
	rt.setGl("up_words", rt.call(f, P("/proc/regex"), null, ["up|north|fore"])); // code/modules/surgery/organs/vocal_cords.dm:234
	rt.setGl("down_words", rt.call(f, P("/proc/regex"), null, ["down|south|aft"])); // code/modules/surgery/organs/vocal_cords.dm:235
	rt.setGl("walk_words", rt.call(f, P("/proc/regex"), null, ["slow down"])); // code/modules/surgery/organs/vocal_cords.dm:236
	rt.setGl("run_words", rt.call(f, P("/proc/regex"), null, ["run"])); // code/modules/surgery/organs/vocal_cords.dm:237
	rt.setGl("helpintent_words", rt.call(f, P("/proc/regex"), null, ["help|hug"])); // code/modules/surgery/organs/vocal_cords.dm:238
	rt.setGl("disarmintent_words", rt.call(f, P("/proc/regex"), null, ["disarm"])); // code/modules/surgery/organs/vocal_cords.dm:239
	rt.setGl("grabintent_words", rt.call(f, P("/proc/regex"), null, ["grab"])); // code/modules/surgery/organs/vocal_cords.dm:240
	rt.setGl("harmintent_words", rt.call(f, P("/proc/regex"), null, ["harm|fight|punch"])); // code/modules/surgery/organs/vocal_cords.dm:241
	rt.setGl("throwmode_words", rt.call(f, P("/proc/regex"), null, ["throw|catch"])); // code/modules/surgery/organs/vocal_cords.dm:242
	rt.setGl("flip_words", rt.call(f, P("/proc/regex"), null, ["flip|rotate|revolve|roll|somersault"])); // code/modules/surgery/organs/vocal_cords.dm:243
	rt.setGl("speak_words", rt.call(f, P("/proc/regex"), null, ["speak|say something"])); // code/modules/surgery/organs/vocal_cords.dm:244
	rt.setGl("getup_words", rt.call(f, P("/proc/regex"), null, ["get up"])); // code/modules/surgery/organs/vocal_cords.dm:245
	rt.setGl("sit_words", rt.call(f, P("/proc/regex"), null, ["sit"])); // code/modules/surgery/organs/vocal_cords.dm:246
	rt.setGl("stand_words", rt.call(f, P("/proc/regex"), null, ["stand"])); // code/modules/surgery/organs/vocal_cords.dm:247
	rt.setGl("dance_words", rt.call(f, P("/proc/regex"), null, ["dance"])); // code/modules/surgery/organs/vocal_cords.dm:248
	rt.setGl("jump_words", rt.call(f, P("/proc/regex"), null, ["jump"])); // code/modules/surgery/organs/vocal_cords.dm:249
	rt.setGl("salute_words", rt.call(f, P("/proc/regex"), null, ["salute"])); // code/modules/surgery/organs/vocal_cords.dm:250
	rt.setGl("deathgasp_words", rt.call(f, P("/proc/regex"), null, ["play dead"])); // code/modules/surgery/organs/vocal_cords.dm:251
	rt.setGl("clap_words", rt.call(f, P("/proc/regex"), null, ["clap|applaud"])); // code/modules/surgery/organs/vocal_cords.dm:252
	rt.setGl("honk_words", rt.call(f, P("/proc/regex"), null, ["ho+nk"])); // code/modules/surgery/organs/vocal_cords.dm:253
	rt.setGl("multispin_words", rt.call(f, P("/proc/regex"), null, ["like a record baby|right round"])); // code/modules/surgery/organs/vocal_cords.dm:254
	rt.setGl("banned_edits#3", rt.list("x", "y", "z")); // code/game/turfs/turf.dm:28
	rt.setGl("lava_safeties_typecache", rt.call(f, P("/proc/typecacheof"), null, [rt.list(T("/obj/structure/lattice/catwalk"), T("/obj/structure/stone_tile"))])); // code/game/turfs/simulated/floor/plating/lava.dm:57
	rt.setGl("chasm_safeties_typecache", rt.call(f, P("/proc/typecacheof"), null, [rt.list(T("/obj/structure/lattice/catwalk"), T("/obj/structure/stone_tile"))])); // code/game/turfs/simulated/chasm.dm:59
	rt.setGl("cookieoffset", rt.call(f, P("/proc/rand"), null, [1, 9999])); // code/datums/datumvars.dm:41
	rt.setGl("nicknames", rt.callName(f, rt.world(), "file2list", ["config/admin_nicknames.txt"])); // code/modules/admin/verbs/deadsay.dm:22
	rt.setGl("appearance_bro", rt.new_(f, T("/image"), [])); // code/controllers/subsystem/processing/overlays.dm:84
	rt.setGl("firstname", rt.new_(f, T("/regex"), ["^[^\\s-]+"])); // code/modules/mob/mob_helpers.dm:278
	rt.setGl("whiteness", rt.alist(f, [T("/obj/item/clothing/under/color/white"), 2, T("/obj/item/clothing/under/rank/bartender"), 1, T("/obj/item/clothing/under/rank/chef"), 1, T("/obj/item/clothing/under/rank/chief_engineer"), 1, T("/obj/item/clothing/under/rank/scientist"), 1, T("/obj/item/clothing/under/rank/chemist"), 1, T("/obj/item/clothing/under/rank/chief_medical_officer"), 1, T("/obj/item/clothing/under/rank/geneticist"), 1, T("/obj/item/clothing/under/rank/virologist"), 1, T("/obj/item/clothing/under/rank/nursesuit"), 1, T("/obj/item/clothing/under/rank/medical"), 1, T("/obj/item/clothing/under/rank/det"), 1, T("/obj/item/clothing/under/suit_jacket/white"), 0.5, T("/obj/item/clothing/under/burial"), 1])); // code/game/gamemodes/devil/devil.dm:9
	rt.setGl("alien_name_regex", rt.new_(f, T("/regex"), ["alien (larva|sentinel|drone|hunter|praetorian|queen)( \\(\\d+\\))?"])); // code/modules/mob/living/carbon/alien/alien.dm:33
	rt.setGl("slime_name_regex", rt.new_(f, T("/regex"), ["\\w+ (baby|adult) slime \\(\\d+\\)"])); // code/modules/mob/living/simple_animal/slime/slime.dm:67
	rt.setGl("hostile_machines", rt.call(f, P("/proc/typecacheof"), null, [rt.list(T("/obj/machinery/porta_turret"), T("/obj/mecha"), T("/obj/structure/destructible/clockwork/ocular_warden"))])); // code/modules/mob/living/simple_animal/hostile/hostile.dm:109
	rt.setGl("blacklist_typecache", rt.call(f, P("/proc/typecacheof"), null, [rt.list(T("/obj/screen"), T("/obj/singularity"), T("/mob/living/simple_animal/hostile/morph"), T("/obj/effect"))])); // code/game/gamemodes/miniantags/morph/morph.dm:38
	rt.setGl("edibles", rt.call(f, P("/proc/typecacheof"), null, [rt.list(T("/mob/living/simple_animal/butterfly"), T("/mob/living/simple_animal/cockroach"))])); // code/modules/mob/living/simple_animal/friendly/lizard.dm:24
	rt.setGl("charged_overlay", rt.call(f, P("/proc/image"), null, ["icon", rt.rsc("icons/obj/guns/energy.dmi"), "icon_state", "esniper_charged"], rt.Args.Named)); // code/modules/projectiles/guns/beam_rifle.dm:63
	rt.setGl("drained_overlay", rt.call(f, P("/proc/image"), null, ["icon", rt.rsc("icons/obj/guns/energy.dmi"), "icon_state", "esniper_empty"], rt.Args.Named)); // code/modules/projectiles/guns/beam_rifle.dm:64
	rt.setGl("non_revealed_runes", subtract(subtract(rt.call(f, P("/proc/typesof"), null, [T("/obj/effect/rune")]), T("/obj/effect/rune")), T("/obj/effect/rune/malformed"))); // code/game/gamemodes/cult/ritual.dm:20
	rt.setGl("banned_spells", rt.list(T("/obj/item/weapon/spellbook/oneuse/mimery_blockade"), T("/obj/item/weapon/spellbook/oneuse/mimery_guns"))); // code/game/gamemodes/wizard/spellbook.dm:902
	rt.setGl("fridges", rt.alist(f, [T("/obj/machinery/smartfridge"), "plant produce", T("/obj/machinery/smartfridge/food"), "food", T("/obj/machinery/smartfridge/drinks"), "drinks", T("/obj/machinery/smartfridge/extract"), "slimes", T("/obj/machinery/smartfridge/chemistry"), "chems", T("/obj/machinery/smartfridge/chemistry/virology"), "viruses", T("/obj/machinery/smartfridge/disks"), "disks"])); // code/modules/food_and_drinks/kitchen_machinery/smartfridge.dm:41
	rt.setGl("pipe_types", rt.list(T("/obj/machinery/atmospherics/pipe/simple"), T("/obj/machinery/atmospherics/pipe/manifold"), T("/obj/machinery/atmospherics/pipe/manifold4w"), T("/obj/machinery/atmospherics/pipe/heat_exchanging/simple"), T("/obj/machinery/atmospherics/pipe/heat_exchanging/manifold"), T("/obj/machinery/atmospherics/pipe/heat_exchanging/manifold4w"), T("/obj/machinery/atmospherics/pipe/heat_exchanging/junction"), T("/obj/machinery/atmospherics/components/unary/portables_connector"), T("/obj/machinery/atmospherics/components/unary/vent_pump"), T("/obj/machinery/atmospherics/components/unary/vent_scrubber"), T("/obj/machinery/atmospherics/components/unary/outlet_injector"), T("/obj/machinery/atmospherics/components/unary/heat_exchanger"), T("/obj/machinery/atmospherics/components/binary/pump"), T("/obj/machinery/atmospherics/components/binary/passive_gate"), T("/obj/machinery/atmospherics/components/binary/volume_pump"), T("/obj/machinery/atmospherics/components/binary/valve"), T("/obj/machinery/atmospherics/components/binary/valve/digital"), T("/obj/machinery/atmospherics/components/trinary/filter"), T("/obj/machinery/atmospherics/components/trinary/mixer"))); // code/game/machinery/pipe/construction.dm:25
	rt.setGl("cards_against_space", rt.alist(f, ["cas_white", rt.callName(f, rt.world(), "file2list", ["strings/cas_white.txt"]), "cas_black", rt.callName(f, rt.world(), "file2list", ["strings/cas_black.txt"])])); // code/modules/games/cas.dm:31
	rt.setGl("charge_machines", rt.call(f, P("/proc/typecacheof"), null, [rt.list(T("/obj/machinery/cell_charger"), T("/obj/machinery/recharger"), T("/obj/machinery/recharge_station"), T("/obj/machinery/mech_bay_recharge_port"))])); // code/game/objects/items/robot/robot_items.dm:156
	rt.setGl("label2types", rt.alist(f, ["n2", T("/obj/machinery/portable_atmospherics/canister/nitrogen"), "o2", T("/obj/machinery/portable_atmospherics/canister/oxygen"), "co2", T("/obj/machinery/portable_atmospherics/canister/carbon_dioxide"), "plasma", T("/obj/machinery/portable_atmospherics/canister/toxins"), "n2o", T("/obj/machinery/portable_atmospherics/canister/nitrous_oxide"), "bz", T("/obj/machinery/portable_atmospherics/canister/bz"), "air", T("/obj/machinery/portable_atmospherics/canister/air"), "freon", T("/obj/machinery/portable_atmospherics/canister/freon"), "water vapor", T("/obj/machinery/portable_atmospherics/canister/water_vapor"), "caution", T("/obj/machinery/portable_atmospherics/canister")])); // code/modules/atmospherics/machinery/portable/canister.dm:39
	rt.setGl("dmmRegex", rt.new_(f, T("/regex"), ["\"([a-zA-Z]+)\" = \\(((?:.|\n)*?)\\)\n(?!\t)|\\((\\d+),(\\d+),(\\d+)\\) = \\{\"([a-zA-Z\n]*)\"\\}", "g"])); // code/modules/mapping/reader.dm:11
	rt.setGl("trimQuotesRegex", rt.new_(f, T("/regex"), ["^[\\s\n]+\"?|\"?[\\s\n]+$|^\"|\"$", "g"])); // code/modules/mapping/reader.dm:13
	rt.setGl("trimRegex", rt.new_(f, T("/regex"), ["^[\\s\n]+|[\\s\n]+$", "g"])); // code/modules/mapping/reader.dm:15
	return f.dot;
});
