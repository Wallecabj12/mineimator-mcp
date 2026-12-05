// Constants mirrored from the Mine-imator source (stuffbydavid/mine-imator, GmProject/scripts).
// They describe the .miproject JSON format (format 34 = "2.0 Pre 5" and later).

export const PROJECT_FORMAT = 34;
export const CREATED_IN = "Mine-imator MCP";

// e_value order (app_startup_lists.gml). Keyframe / default_values keys use these names.
export const VALUE_NAMES = [
  "POS_X", "POS_Y", "POS_Z", "ROT_X", "ROT_Y", "ROT_Z", "SCA_X", "SCA_Y", "SCA_Z",
  "BEND_ANGLE", "BEND_ANGLE_X", "BEND_ANGLE_Y", "BEND_ANGLE_Z",
  "ALPHA", "RGB_ADD", "RGB_SUB", "RGB_MUL", "HSB_ADD", "HSB_SUB", "HSB_MUL",
  "MIX_COLOR", "GLOW_COLOR", "MIX_PERCENT", "EMISSIVE", "METALLIC", "ROUGHNESS",
  "SUBSURFACE", "SUBSURFACE_RADIUS_RED", "SUBSURFACE_RADIUS_GREEN", "SUBSURFACE_RADIUS_BLUE",
  "SUBSURFACE_COLOR", "WIND_INFLUENCE",
  "SPAWN", "FREEZE", "CLEAR", "CUSTOM_SEED", "SEED", "ATTRACTOR", "FORCE", "FORCE_DIRECTIONAL", "FORCE_VORTEX",
  "LIGHT_COLOR", "LIGHT_STRENGTH", "LIGHT_SPECULAR_STRENGTH", "LIGHT_SIZE", "LIGHT_RANGE",
  "LIGHT_FADE_SIZE", "LIGHT_SPOT_RADIUS", "LIGHT_SPOT_SHARPNESS",
  "CAM_FOV", "CAM_BLADE_AMOUNT", "CAM_BLADE_ANGLE", "CAM_LIGHT_MANAGEMENT", "CAM_TONEMAPPER",
  "CAM_EXPOSURE", "CAM_GAMMA", "CAM_ROTATE", "CAM_ROTATE_DISTANCE", "CAM_ROTATE_ANGLE_XY",
  "CAM_ROTATE_ANGLE_Z", "CAM_SHAKE", "CAM_SHAKE_MODE", "CAM_SHAKE_STRENGTH_X", "CAM_SHAKE_STRENGTH_Y",
  "CAM_SHAKE_STRENGTH_Z", "CAM_SHAKE_SPEED_X", "CAM_SHAKE_SPEED_Y", "CAM_SHAKE_SPEED_Z",
  "CAM_DOF", "CAM_DOF_DEPTH", "CAM_DOF_RANGE", "CAM_DOF_FADE_SIZE", "CAM_DOF_BLUR_SIZE",
  "CAM_DOF_BLUR_RATIO", "CAM_DOF_BIAS", "CAM_DOF_THRESHOLD", "CAM_DOF_GAIN", "CAM_DOF_FRINGE",
  "CAM_DOF_FRINGE_ANGLE_RED", "CAM_DOF_FRINGE_ANGLE_GREEN", "CAM_DOF_FRINGE_ANGLE_BLUE",
  "CAM_DOF_FRINGE_RED", "CAM_DOF_FRINGE_GREEN", "CAM_DOF_FRINGE_BLUE",
  "CAM_BLOOM", "CAM_BLOOM_THRESHOLD", "CAM_BLOOM_INTENSITY", "CAM_BLOOM_RADIUS", "CAM_BLOOM_RATIO", "CAM_BLOOM_BLEND",
  "CAM_LENS_DIRT", "CAM_LENS_DIRT_BLOOM", "CAM_LENS_DIRT_GLOW", "CAM_LENS_DIRT_RADIUS",
  "CAM_LENS_DIRT_INTENSITY", "CAM_LENS_DIRT_POWER",
  "CAM_COLOR_CORRECTION", "CAM_CONTRAST", "CAM_BRIGHTNESS", "CAM_SATURATION", "CAM_VIBRANCE", "CAM_COLOR_BURN",
  "CAM_GRAIN", "CAM_GRAIN_STRENGTH", "CAM_GRAIN_SATURATION", "CAM_GRAIN_SIZE",
  "CAM_VIGNETTE", "CAM_VIGNETTE_RADIUS", "CAM_VIGNETTE_SOFTNESS", "CAM_VIGNETTE_STRENGTH", "CAM_VIGNETTE_COLOR",
  "CAM_CA", "CAM_CA_BLUR_AMOUNT", "CAM_CA_DISTORT_CHANNELS", "CAM_CA_RED_OFFSET", "CAM_CA_GREEN_OFFSET", "CAM_CA_BLUE_OFFSET",
  "CAM_DISTORT", "CAM_DISTORT_REPEAT", "CAM_DISTORT_ZOOM_AMOUNT", "CAM_DISTORT_AMOUNT",
  "CAM_SIZE_USE_PROJECT", "CAM_SIZE_KEEP_ASPECT_RATIO", "CAM_WIDTH", "CAM_HEIGHT",
  "BG_IMAGE_SHOW", "BG_IMAGE_ROTATION", "BG_SKY_MOON_PHASE", "BG_SKY_TIME", "BG_SKY_ROTATION",
  "BG_SUNLIGHT_STRENGTH", "BG_SUNLIGHT_ANGLE", "BG_SKY_SUN_ANGLE", "BG_SKY_SUN_SCALE",
  "BG_SKY_MOON_ANGLE", "BG_SKY_MOON_SCALE", "BG_TWILIGHT", "BG_SKY_CLOUDS_SHOW", "BG_SKY_CLOUDS_SPEED",
  "BG_SKY_CLOUDS_HEIGHT", "BG_SKY_CLOUDS_OFFSET", "BG_GROUND_SHOW", "BG_GROUND_SLOT", "BG_BIOME",
  "BG_SKY_COLOR", "BG_SKY_CLOUDS_COLOR", "BG_SUNLIGHT_COLOR", "BG_AMBIENT_COLOR", "BG_NIGHT_COLOR",
  "BG_GRASS_COLOR", "BG_FOLIAGE_COLOR", "BG_WATER_COLOR", "BG_LEAVES_OAK_COLOR", "BG_LEAVES_SPRUCE_COLOR",
  "BG_LEAVES_BIRCH_COLOR", "BG_LEAVES_JUNGLE_COLOR", "BG_LEAVES_ACACIA_COLOR", "BG_LEAVES_DARK_OAK_COLOR",
  "BG_LEAVES_MANGROVE_COLOR", "BG_FOG_SHOW", "BG_FOG_SKY", "BG_FOG_CUSTOM_COLOR", "BG_FOG_COLOR",
  "BG_FOG_CUSTOM_OBJECT_COLOR", "BG_FOG_OBJECT_COLOR", "BG_FOG_DISTANCE", "BG_FOG_SIZE", "BG_FOG_HEIGHT",
  "BG_WIND", "BG_WIND_SPEED", "BG_WIND_STRENGTH", "BG_WIND_DIRECTION", "BG_WIND_DIRECTIONAL_SPEED",
  "BG_WIND_DIRECTIONAL_STRENGTH", "BG_TEXTURE_ANI_SPEED",
  "TEXTURE_OBJ", "TEXTURE_MATERIAL_OBJ", "TEXTURE_NORMAL_OBJ",
  "SOUND_OBJ", "SOUND_VOLUME", "SOUND_PITCH", "SOUND_START", "SOUND_END",
  "TEXT", "TEXT_FONT", "TEXT_HALIGN", "TEXT_VALIGN", "TEXT_AA", "TEXT_OUTLINE", "TEXT_OUTLINE_COLOR",
  "CUSTOM_ITEM_SLOT", "ITEM_SLOT", "ITEM_NAME",
  "PATH_OBJ", "PATH_OFFSET", "PATH_POINT_ANGLE", "PATH_POINT_SCALE",
  "IK_TARGET", "IK_BLEND", "IK_TARGET_ANGLE", "IK_ANGLE_OFFSET",
  "VISIBLE", "TRANSITION", "EASE_IN_X", "EASE_IN_Y", "EASE_OUT_X", "EASE_OUT_Y",
];

export const BOOL_VALUES = new Set([
  "SPAWN", "FREEZE", "CLEAR", "CUSTOM_SEED", "BG_IMAGE_SHOW", "BG_SKY_CLOUDS_SHOW", "BG_GROUND_SHOW",
  "BG_FOG_SHOW", "BG_WIND", "CAM_LIGHT_MANAGEMENT", "CAM_ROTATE", "CAM_DOF", "CAM_DOF_FRINGE", "CAM_SHAKE",
  "CAM_BLOOM", "CAM_COLOR_CORRECTION", "CAM_GRAIN", "CAM_VIGNETTE", "CAM_CA", "CAM_CA_DISTORT_CHANNELS",
  "CAM_DISTORT", "CAM_DISTORT_REPEAT", "CAM_SIZE_USE_PROJECT", "CAM_SIZE_KEEP_ASPECT_RATIO", "TEXT_AA",
  "TEXT_OUTLINE", "VISIBLE",
]);

export const COLOR_VALUES = new Set([
  "RGB_ADD", "RGB_SUB", "RGB_MUL", "HSB_ADD", "HSB_SUB", "HSB_MUL", "MIX_COLOR", "GLOW_COLOR",
  "SUBSURFACE_COLOR", "LIGHT_COLOR", "CAM_BLOOM_BLEND", "CAM_COLOR_BURN", "CAM_VIGNETTE_COLOR",
  "BG_SKY_COLOR", "BG_SKY_CLOUDS_COLOR", "BG_SUNLIGHT_COLOR", "BG_AMBIENT_COLOR", "BG_NIGHT_COLOR",
  "BG_GRASS_COLOR", "BG_FOLIAGE_COLOR", "BG_WATER_COLOR", "BG_LEAVES_OAK_COLOR", "BG_LEAVES_SPRUCE_COLOR",
  "BG_LEAVES_BIRCH_COLOR", "BG_LEAVES_JUNGLE_COLOR", "BG_LEAVES_ACACIA_COLOR", "BG_LEAVES_DARK_OAK_COLOR",
  "BG_LEAVES_MANGROVE_COLOR", "BG_FOG_COLOR", "TEXT_OUTLINE_COLOR",
]);

export const STRING_VALUES = new Set(["TEXT", "TEXT_HALIGN", "TEXT_VALIGN", "TRANSITION", "BG_BIOME"]);

// Values that hold a reference (save id) to another timeline/resource.
export const REF_VALUES = new Set([
  "PATH_OBJ", "ATTRACTOR", "IK_TARGET", "IK_TARGET_ANGLE", "TEXTURE_OBJ", "TEXTURE_MATERIAL_OBJ",
  "TEXTURE_NORMAL_OBJ", "SOUND_OBJ", "TEXT_FONT",
]);

export const TRANSITIONS = [
  "linear", "instant", "bezier",
  "easeinquad", "easeoutquad", "easeinoutquad", "easeincubic", "easeoutcubic", "easeinoutcubic",
  "easeinquart", "easeoutquart", "easeinoutquart", "easeinquint", "easeoutquint", "easeinoutquint",
  "easeinsine", "easeoutsine", "easeinoutsine", "easeinexpo", "easeoutexpo", "easeinoutexpo",
  "easeincirc", "easeoutcirc", "easeinoutcirc", "easeinelastic", "easeoutelastic", "easeinoutelastic",
  "easeinback", "easeoutback", "easeinoutback", "easeinbounce", "easeoutbounce", "easeinoutbounce",
];

export const TEMPLATE_TYPES = [
  "char", "spblock", "scenery", "item", "block", "bodypart", "particles", "text",
  "cube", "cone", "cylinder", "sphere", "surface", "model",
];

export const TIMELINE_TYPES = [
  ...TEMPLATE_TYPES,
  "camera", "spotlight", "pointlight", "folder", "background", "audio", "path", "pathpoint", "shape", "lightsource",
];

export const SHAPE_TYPES = ["cube", "cone", "cylinder", "sphere", "surface"];

export const RESOURCE_TYPES = [
  "pack", "packunzipped", "skin", "downloadskin", "itemsheet", "legacyblocksheet", "blocksheet",
  "scenery", "fromworld", "particlesheet", "texture", "font", "sound", "model",
];

// Keys accepted inside the "background" object of a project.
export const BACKGROUND_KEYS = [
  "image_show", "image", "image_type", "image_stretch", "image_box_mapped", "image_rotation",
  "sky_sun_tex", "sky_sun_angle", "sky_sun_scale", "sky_moon_tex", "sky_moon_phase", "sky_moon_angle",
  "sky_moon_scale", "sky_time", "sky_rotation", "sunlight_strength", "sunlight_angle", "twilight",
  "sky_clouds_show", "sky_clouds_mode", "sky_clouds_tex", "sky_clouds_speed", "sky_clouds_height",
  "sky_clouds_size", "sky_clouds_thickness", "sky_clouds_offset", "ground_show", "ground_name",
  "ground_tex", "ground_tex_material", "ground_tex_normal", "biome", "sky_color", "sky_clouds_color",
  "sunlight_color", "ambient_color", "night_color", "foliage_color", "grass_color", "water_color",
  "leaves_oak_color", "leaves_spruce_color", "leaves_birch_color", "leaves_jungle_color",
  "leaves_acacia_color", "leaves_dark_oak_color", "leaves_mangrove_color", "fog_show", "fog_sky",
  "fog_color_custom", "fog_color", "fog_object_color_custom", "fog_object_color", "fog_distance",
  "fog_size", "fog_height", "wind", "wind_speed", "wind_strength", "wind_direction",
  "wind_directional_speed", "wind_directional_strength", "texture_animation_speed",
];

// Keys accepted inside the "render" object of a project.
export const RENDER_KEYS = [
  "render_samples", "render_distance", "render_ssao", "render_ssao_radius", "render_ssao_power",
  "render_ssao_color", "render_shadows", "render_shadows_sun_buffer_size", "render_shadows_spot_buffer_size",
  "render_shadows_point_buffer_size", "render_shadows_transparent", "render_subsurface_samples",
  "render_subsurface_highlight", "render_subsurface_highlight_strength", "render_indirect",
  "render_indirect_precision", "render_indirect_blur_radius", "render_indirect_strength",
  "render_reflections", "render_reflections_precision", "render_reflections_thickness",
  "render_reflections_fade_amount", "render_glow", "render_glow_radius", "render_glow_intensity",
  "render_glow_falloff", "render_glow_falloff_radius", "render_glow_falloff_intensity", "render_aa",
  "render_aa_power", "bend_style", "opaque_leaves", "liquid_animation", "water_reflections",
  "block_emissive", "block_subsurface", "glint_speed", "glint_strength", "texture_filtering",
  "transparent_block_texture_filtering", "texture_filtering_level", "render_alpha_mode", "tonemapper",
  "exposure", "gamma", "material_maps",
];
