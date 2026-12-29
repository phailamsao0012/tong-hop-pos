package vn.megatech.tonghoppos

import androidx.compose.animation.core.Animatable
import androidx.compose.animation.core.CubicBezierEasing
import androidx.compose.animation.core.LinearEasing
import androidx.compose.animation.core.tween
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.aspectRatio
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.width
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.State
import androidx.compose.runtime.derivedStateOf
import androidx.compose.runtime.mutableDoubleStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.withFrameNanos
import androidx.compose.ui.Modifier
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.graphics.PathFillType
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.StrokeJoin
import androidx.compose.ui.graphics.TransformOrigin
import androidx.compose.ui.graphics.drawscope.DrawScope
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.graphics.drawscope.clipPath
import androidx.compose.ui.graphics.drawscope.rotate
import androidx.compose.ui.graphics.drawscope.scale
import androidx.compose.ui.graphics.drawscope.translate
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.graphics.vector.PathParser
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import kotlin.math.PI
import kotlin.math.cos
import kotlin.math.exp
import kotlin.math.floor
import kotlin.math.sin

// 29/12: chép theo iPhone bản 32. Màn vào nền sáng "kiểu B" (anh chọn 23/12/2026): logo sống ở màn đăng nhập.
// Hình logo chép nguyên LogoArt.swift (khung 670×640, bỏ chữ); chuyển động chép MegatechMascot.swift; nền chép EntryLook.swift.

/** Hình logo MEGATECH tách lớp (cánh đồng, bò, lợn, gà, hai cây thông). Web đổi logo thì chép lại các chuỗi này. */
object LogoArt {
    const val width = 670f
    const val height = 640f

    private const val fieldD = "M303.9 630.3C301.9 630.0 300.1 628.2 296.9 623.2C294.6 619.5 290.6 613.4 288.1 609.5C283.0 601.7 263.3 573.6 260.8 570.5C259.8 569.4 255.5 563.9 251.0 558.2C219.9 518.6 178.1 475.7 141.5 445.9C118.6 427.2 80.3 400.3 68.0 394.2C66.6 393.5 63.9 392.0 62.0 390.9C54.6 386.3 41.9 379.8 41.4 380.3C41.1 380.5 44.6 383.8 49.2 387.6C57.4 394.4 74.8 409.2 82.5 416.0C108.5 439.0 147.8 480.1 172.0 509.5C191.2 532.9 227.0 581.9 227.0 584.7C227.0 585.0 228.3 586.9 229.9 588.9C231.4 590.9 232.9 593.0 233.1 593.5C233.5 594.6 241.9 608.6 245.2 613.8C247.7 617.6 248.3 619.0 247.8 619.5C247.4 619.9 231.1 615.0 226.5 613.0C225.4 612.5 218.9 609.8 212.0 606.9C161.6 585.9 114.5 548.9 79.6 503.0C76.5 498.9 73.2 494.6 72.4 493.5C63.6 482.3 42.7 444.3 37.0 429.5C21.8 389.3 16.0 360.4 16.0 324.3L16.0 305.0L18.5 305.0C25.4 305.0 101.6 322.9 135.0 332.4C155.1 338.1 174.0 343.3 177.0 344.0C180.0 344.7 182.9 345.8 183.5 346.4C186.7 350.1 202.8 354.3 205.5 352.0C206.3 351.3 207.8 351.1 208.7 351.4C210.2 352.0 209.9 352.4 207.2 353.7C205.4 354.6 204.1 355.4 204.2 355.5C204.4 355.7 213.7 360.5 225.0 366.2C287.2 397.9 339.0 436.8 398.5 496.4C421.2 519.1 429.4 527.7 440.0 539.5C441.9 541.7 448.0 548.5 453.5 554.5C465.2 567.5 483.0 588.5 483.0 589.3C483.0 591.5 430.3 614.8 428.9 613.2C428.5 612.8 423.4 606.5 417.6 599.2C404.0 582.3 404.3 582.6 393.0 570.1C355.4 528.1 316.2 492.0 269.0 455.9C259.6 448.7 233.0 429.5 231.5 428.9C230.9 428.7 225.3 425.1 219.0 420.9C172.8 390.3 119.4 363.6 74.7 348.5C54.1 341.6 33.2 336.1 36.1 338.3C36.3 338.5 46.9 343.8 59.5 350.2C87.3 364.1 120.9 383.4 144.5 399.0C160.7 409.8 177.3 421.2 180.6 423.9C182.3 425.3 186.8 428.7 190.6 431.5C194.4 434.2 204.1 441.8 212.3 448.5C220.4 455.1 229.0 462.1 231.4 464.0C249.8 478.8 292.9 521.7 310.8 543.0C319.4 553.3 334.2 571.8 338.8 578.0C351.9 595.7 371.3 625.6 370.7 627.3C369.9 629.9 316.7 632.3 303.9 630.3ZM504.3 559.4C501.1 555.3 488.0 539.8 487.1 539.0C486.7 538.7 480.5 532.0 473.3 524.0C466.1 516.0 455.9 505.2 450.6 500.0C445.3 494.8 441.0 489.8 441.0 488.9C441.0 487.3 449.8 481.0 451.9 481.0C452.4 481.0 453.0 480.7 453.2 480.2C454.2 477.9 490.7 456.0 520.0 440.0C535.1 431.8 585.9 407.1 598.0 402.0C604.9 399.2 610.9 396.4 611.5 395.9C612.0 395.4 613.0 395.0 613.8 395.0C614.5 395.0 617.2 394.1 619.8 392.9C622.4 391.8 625.4 390.5 626.5 390.0C627.6 389.5 629.2 388.9 630.0 388.7C633.6 387.5 626.2 388.1 619.6 389.6C602.4 393.4 582.3 398.2 580.0 398.9C578.6 399.4 574.6 400.6 571.0 401.5C563.1 403.7 537.9 411.6 533.0 413.5C531.1 414.2 523.2 417.2 515.5 420.0C488.5 430.1 466.0 440.0 435.2 455.7L414.8 466.1L411.5 463.3C391.9 446.9 380.9 438.0 378.6 436.5C376.4 435.0 376.1 434.5 377.2 433.4C378.5 432.2 407.4 417.5 417.5 413.0C420.2 411.7 425.4 409.4 428.9 407.8C432.5 406.2 437.4 404.0 439.9 403.0C442.5 402.1 449.2 399.3 455.0 397.0C472.5 389.9 488.7 384.3 515.5 376.0C545.2 366.8 585.9 357.5 619.0 352.3L630.5 350.5L617.8 349.7C608.7 349.0 597.7 349.3 578.8 350.4C519.1 354.2 477.0 362.5 414.5 383.2C409.6 384.8 404.6 386.6 403.5 387.1C402.4 387.6 396.3 390.0 390.0 392.4C373.6 398.7 362.1 403.5 355.3 406.9C345.1 412.1 345.9 412.3 329.9 401.7C311.6 389.7 304.8 385.4 300.2 382.8C287.5 375.6 283.8 373.9 282.5 374.4C281.7 374.7 281.0 374.5 281.0 374.0C281.0 373.4 291.4 373.0 308.5 373.0L335.9 373.0L336.2 365.9L336.5 358.8L357.5 352.4C375.3 347.0 383.8 345.1 413.0 339.9C445.6 334.2 450.2 333.7 494.5 330.2L541.5 326.5L591.9 326.8L642.3 327.1L641.7 338.8C641.2 349.0 639.7 359.5 635.9 379.5C635.4 382.2 634.4 386.8 633.6 389.5C629.0 405.4 626.9 412.0 625.5 414.6C624.7 416.2 624.0 418.2 624.0 419.0C624.0 420.9 607.2 454.7 602.9 461.5C596.1 472.3 582.3 491.6 578.5 495.6C578.0 496.2 575.1 499.6 572.1 503.1C559.7 517.8 516.8 557.7 508.8 562.1C507.5 562.8 506.5 562.2 504.3 559.4Z"
    private const val cowBodyD = "M336.0 356.6C336.0 353.6 338.5 352.7 364.2 346.5C383.7 341.7 385.8 340.8 382.5 338.0C381.6 337.2 381.0 335.1 381.0 332.4C381.0 327.6 379.6 323.2 377.5 321.6C373.9 318.8 371.2 310.5 370.0 298.2C368.1 279.1 370.0 280.8 374.5 302.1C376.5 311.5 377.7 315.2 379.8 317.8C384.2 323.3 387.0 329.2 387.0 333.1C387.0 338.5 389.7 340.4 396.0 339.6C404.5 338.5 404.0 339.8 403.7 321.2L403.5 304.5L408.6 295.1C411.4 290.0 414.0 286.2 414.2 286.6C415.4 288.7 414.0 296.9 411.9 300.6C409.8 304.1 409.5 306.0 409.2 319.0C408.8 336.1 409.2 337.2 415.5 336.1L419.5 335.5L419.1 316.9C418.7 296.6 418.9 295.9 424.0 298.5C425.6 299.3 429.3 300.6 432.2 301.4L437.5 302.7L438.5 311.4C439.4 319.4 439.7 320.3 442.7 322.6C444.5 323.9 446.1 326.4 446.5 328.1L447.2 331.2L452.9 330.5C463.4 329.3 462.8 330.5 460.4 315.0C458.9 305.9 458.3 304.1 455.9 301.7C450.8 296.7 452.3 296.6 462.5 301.0C468.5 303.5 473.4 305.0 476.0 305.0C478.7 305.0 479.0 305.3 479.0 308.2C479.1 313.9 480.8 319.4 483.2 321.3C484.5 322.3 486.3 323.8 487.3 324.6C488.8 325.8 491.4 325.9 504.3 325.0C512.6 324.5 523.5 323.8 528.5 323.5C533.5 323.2 539.9 322.7 542.8 322.5C547.5 322.0 548.0 322.2 548.0 324.0C548.0 325.4 547.3 326.0 545.8 326.0C544.5 326.0 521.9 327.8 495.5 330.0C434.2 335.0 395.8 341.1 362.0 351.2C350.7 354.5 340.3 357.6 338.8 358.1C336.3 358.8 336.0 358.6 336.0 356.6ZM231.2 348.4C227.8 344.8 225.0 341.2 225.0 340.5C225.0 339.8 224.4 338.7 223.6 338.1C222.3 337.0 220.1 329.5 218.1 319.3C217.0 314.0 217.9 309.0 219.9 309.0C222.5 309.0 224.0 310.3 223.5 312.4C223.2 313.5 223.7 317.9 224.6 322.0C225.5 326.1 226.5 330.9 226.7 332.7C227.0 334.4 228.1 336.6 229.1 337.6C230.1 338.5 231.0 340.0 231.0 340.9C231.0 341.8 233.3 344.7 236.1 347.4C238.8 350.1 240.9 352.8 240.7 353.4C239.8 356.0 237.1 354.6 231.2 348.4ZM207.7 351.3C205.9 350.8 196.0 341.2 196.0 339.9C196.0 339.6 195.0 338.0 193.9 336.6C191.9 334.1 187.0 316.5 187.0 311.9C187.0 310.9 189.7 307.2 193.0 303.8C196.3 300.4 200.4 295.4 202.0 292.6C204.3 288.7 205.0 288.0 205.0 289.8C205.0 293.4 202.6 298.2 197.6 304.3C194.8 307.7 193.0 311.0 193.0 312.5C193.0 317.7 197.2 333.5 199.1 335.6C200.1 336.7 201.0 338.0 201.0 338.4C201.0 338.8 203.2 341.7 206.0 344.8C210.7 350.1 212.0 352.1 210.2 351.9C209.8 351.8 208.7 351.6 207.7 351.3ZM175.5 343.8C173.3 343.2 155.8 338.3 136.5 332.8C116.7 327.1 86.3 319.4 66.5 315.0C47.2 310.7 32.2 307.1 33.0 307.1C35.4 307.0 68.1 312.7 77.5 314.9C93.6 318.7 96.9 319.2 98.5 318.6C100.2 318.0 100.2 316.5 99.7 296.7C99.2 275.7 98.7 272.4 94.1 254.1C91.2 242.5 91.2 242.2 98.5 227.6C113.1 198.1 113.5 192.6 105.5 143.3C98.9 103.1 103.6 87.7 125.9 76.5C132.3 73.3 132.3 72.6 126.2 73.3C114.9 74.6 104.9 81.8 100.1 91.9L97.5 97.5L97.4 148.5C97.4 211.2 97.7 209.3 84.9 228.2C81.6 233.0 78.3 238.4 77.6 240.1L76.3 243.2L74.2 241.0C66.7 233.0 65.3 218.2 71.0 208.8C74.6 202.9 78.3 199.3 85.1 194.8C88.5 192.7 90.0 190.9 90.4 188.8C91.5 183.4 91.0 161.9 89.5 145.5C85.1 97.9 89.4 75.5 106.4 58.4C125.7 39.0 159.1 27.5 196.0 27.5C216.9 27.5 226.7 28.8 251.5 35.2C262.5 38.0 274.2 40.9 277.5 41.6C286.9 43.8 324.7 46.2 341.3 45.7C349.4 45.4 356.2 45.5 356.5 45.9C356.7 46.3 353.9 48.3 350.2 50.3C346.5 52.3 341.7 55.1 339.5 56.5L335.5 59.1L340.0 58.4C342.5 58.1 347.6 56.7 351.5 55.4C355.4 54.1 360.1 52.5 362.0 51.9C365.6 50.7 374.0 47.5 397.0 38.5C404.4 35.6 413.7 32.5 417.7 31.6C433.8 28.0 454.7 31.0 467.1 38.6C471.7 41.4 483.6 42.8 514.4 44.0C527.0 44.5 537.5 45.2 537.8 45.4C538.1 45.7 537.5 48.1 536.5 50.6C534.8 55.2 532.9 62.0 533.5 62.0C533.6 62.0 534.9 60.2 536.4 58.0C537.8 55.8 540.9 52.6 543.3 50.9L547.5 47.9L548.0 105.7C548.4 147.1 548.2 164.6 547.4 167.5C546.7 169.7 545.3 175.8 544.1 181.0C538.6 204.8 532.8 215.5 521.0 223.0C518.5 224.5 514.7 226.3 512.5 226.9C509.2 227.8 508.2 228.7 506.5 232.2C504.3 237.0 492.5 249.3 490.7 248.7C489.9 248.5 489.3 244.7 488.9 238.4C488.6 233.0 488.3 229.2 488.2 230.1C488.1 231.0 486.2 237.2 484.0 243.9C479.5 257.7 479.3 255.9 487.2 267.8C489.8 271.9 492.0 275.6 492.0 276.2C492.0 277.6 486.1 285.0 484.9 285.0C484.4 285.0 484.7 283.2 485.6 281.0C487.2 277.1 487.1 276.9 484.4 272.3C482.9 269.6 481.1 267.0 480.4 266.3C476.9 262.8 471.7 251.0 469.2 241.3L466.5 230.5L462.6 230.2L458.6 229.9L464.2 227.6C471.6 224.6 477.9 219.3 481.2 213.2C484.5 207.3 484.1 206.6 476.0 204.9C470.9 203.8 462.1 204.1 457.3 205.5C455.5 206.1 455.1 205.7 454.5 203.0C454.1 201.3 453.2 199.6 452.4 199.3C450.6 198.6 445.2 200.8 444.1 202.7C443.5 203.9 441.7 203.0 435.4 198.3C431.1 195.0 424.8 191.2 421.5 189.8C412.9 186.1 392.7 182.1 370.0 179.6C367.5 179.3 361.0 178.4 355.5 177.5C350.0 176.7 342.1 175.5 338.0 175.0C322.5 172.9 309.1 170.8 298.0 168.5C276.0 163.9 261.7 162.8 235.0 163.3C198.2 164.0 179.9 168.3 165.3 179.9C162.4 182.1 159.9 184.0 159.6 184.0C159.4 184.0 158.2 182.5 157.1 180.7C152.1 172.5 141.9 174.4 136.8 184.5L134.7 188.4L132.4 185.7C131.1 184.2 129.6 181.2 129.0 179.0C128.3 176.5 127.2 174.9 125.9 174.5C123.1 173.6 122.6 174.4 122.8 178.8C123.2 185.5 126.9 190.8 134.2 195.3C135.8 196.3 137.0 197.9 137.0 198.9C137.0 200.0 138.4 203.4 140.1 206.6C143.1 212.3 143.2 212.7 142.1 218.2C141.5 221.3 140.7 227.6 140.3 232.2L139.7 240.5L134.4 245.4C126.6 252.5 123.9 263.3 124.0 287.5C124.1 306.7 125.2 312.3 129.3 316.3C131.3 318.1 133.1 320.9 133.5 322.6C133.8 324.2 134.3 326.4 134.5 327.6C134.9 329.2 137.2 330.4 145.9 333.3C151.9 335.4 157.1 337.0 157.4 337.0C158.7 337.0 157.9 331.3 155.0 319.7C149.8 299.1 145.6 287.6 137.5 271.6L132.4 261.6L136.4 254.2C139.2 249.1 140.6 247.3 140.8 248.6C142.5 258.2 148.3 270.3 155.5 279.0C161.0 285.7 162.0 288.9 162.0 300.6L162.0 309.7L167.0 315.4C171.9 321.0 178.0 331.5 178.0 334.3C178.0 335.0 179.1 337.8 180.4 340.3C183.0 345.5 182.9 345.6 175.5 343.8ZM481.9 303.2C492.1 295.6 497.0 288.7 497.0 282.1C497.0 277.6 498.6 276.7 501.4 279.6C503.6 281.8 503.4 283.9 500.4 289.6C497.1 295.9 493.0 300.2 487.6 302.8C482.1 305.6 478.5 305.9 481.9 303.2ZM145.2 202.0C143.4 199.0 143.7 198.0 146.6 198.0C148.8 198.0 149.0 198.3 148.5 200.2C147.4 203.7 146.6 204.1 145.2 202.0ZM142.5 191.0C140.9 188.3 145.1 182.0 148.7 182.0C150.1 182.0 153.0 184.7 153.0 186.1C153.0 189.6 144.2 193.8 142.5 191.0ZM202.5 157.1C204.2 153.0 204.2 139.2 202.6 133.9C198.7 121.7 195.3 116.9 197.1 126.2C198.3 132.4 198.2 146.1 196.9 152.0C196.3 154.8 196.0 157.7 196.3 158.4C197.0 160.2 201.7 159.3 202.5 157.1Z"
    private const val cowHeadD = "M528.0 103.0L528.0 45.0L533.0 45.0C538.5 45.0 538.7 45.4 536.5 50.8C534.7 55.1 532.8 62.6 533.9 61.4C534.3 60.9 535.8 58.8 537.4 56.8C538.9 54.7 542.7 51.3 545.8 49.2C551.0 45.6 552.2 45.2 560.0 44.7C565.6 44.4 570.2 43.5 573.5 42.0C584.2 37.2 595.6 33.0 597.7 33.0C602.1 33.0 611.5 28.5 615.9 24.3C618.3 21.9 620.5 20.0 620.7 20.0C621.8 20.0 620.7 28.8 619.1 31.9C616.8 36.4 610.0 42.7 606.6 43.6C602.5 44.6 602.5 47.0 606.8 51.3C611.5 56.0 613.1 55.6 616.4 48.9C619.5 42.8 626.0 38.0 631.2 38.0L635.2 38.0L632.0 41.1C627.7 45.5 625.0 51.2 625.0 56.2C625.0 58.6 624.6 62.0 624.1 63.8C623.3 66.5 623.5 67.7 625.0 70.3C626.1 72.1 627.0 75.3 627.0 77.5C627.1 87.4 632.7 99.8 645.1 118.2C647.3 121.3 649.0 125.0 649.0 126.3C649.0 131.3 642.7 137.7 632.6 143.1C628.3 145.4 629.4 145.7 611.5 138.0C607.0 136.1 605.5 136.0 599.9 137.6C593.5 139.4 591.8 139.3 581.4 136.0C574.3 133.8 574.1 133.8 569.5 135.6C563.2 138.0 556.6 144.9 552.4 153.8L548.9 161.0L538.4 161.0L528.0 161.0L528.0 103.0ZM565.2 117.5C559.9 112.8 557.2 107.9 553.3 96.5L550.9 89.5L551.3 98.5C551.6 106.1 552.0 108.1 554.2 111.5C558.3 117.9 563.3 121.7 567.9 121.9C569.9 122.0 569.6 121.4 565.2 117.5Z"
    private const val pigD = "M218.7 354.1C214.0 352.8 211.3 351.4 210.2 349.8C209.3 348.6 206.9 345.6 204.8 343.4C202.7 341.1 201.0 338.9 201.0 338.5C201.0 338.0 200.1 336.7 199.1 335.6C197.2 333.5 193.0 317.7 193.0 312.5C193.0 311.0 194.8 307.7 197.5 304.5C203.1 297.6 210.6 282.0 208.3 282.0C207.9 282.0 205.7 285.4 203.6 289.5C201.3 293.9 197.0 299.7 193.3 303.5C189.8 307.1 187.0 310.9 187.0 311.9C187.0 316.5 191.9 334.1 193.9 336.6C195.0 338.0 196.0 339.6 196.0 340.1C196.0 340.6 197.9 342.7 200.2 344.9C202.6 347.1 204.2 349.1 203.9 349.4C203.6 349.8 199.1 349.1 193.9 347.9C183.1 345.5 180.9 343.8 178.6 336.2C176.4 328.7 172.5 321.7 167.0 315.4L162.0 309.7L162.0 300.6C162.0 288.9 161.0 285.7 155.5 279.0C148.3 270.3 142.5 258.2 140.8 248.6C140.6 247.3 139.2 249.1 136.4 254.2L132.4 261.6L137.5 271.6C145.6 287.6 149.8 299.1 155.0 319.7C157.9 331.3 158.7 337.0 157.4 337.0C157.1 337.0 151.9 335.4 145.9 333.3C136.6 330.2 134.9 329.3 134.5 327.3C134.2 326.1 133.8 323.9 133.5 322.6C133.2 321.2 131.9 318.8 130.5 317.2L128.0 314.2L128.0 282.9L128.0 251.7L133.8 246.0L139.7 240.3L140.3 232.1C140.7 227.6 141.5 221.2 142.2 218.0C143.2 212.9 143.1 211.9 141.7 209.6C139.6 206.5 139.6 206.0 141.5 206.0C142.8 206.0 143.0 203.7 143.0 191.5C143.0 177.1 143.0 176.9 145.4 176.0C149.2 174.6 154.7 176.8 157.1 180.7C158.2 182.5 159.4 184.0 159.6 184.0C159.9 184.0 162.4 182.1 165.3 179.9C179.9 168.3 198.2 164.0 235.0 163.3C261.7 162.8 276.0 163.9 298.0 168.5C309.1 170.8 322.5 172.9 338.0 175.0C342.1 175.5 350.0 176.7 355.5 177.5C361.0 178.4 367.5 179.3 370.0 179.6C392.7 182.1 412.9 186.1 421.5 189.8C424.8 191.2 431.1 195.0 435.4 198.3C441.7 203.0 443.5 203.9 444.1 202.7C445.2 200.8 450.6 198.6 452.4 199.3C453.2 199.6 454.1 201.2 454.5 202.9C454.9 204.6 455.4 206.0 455.6 206.0C455.9 206.0 458.1 205.5 460.4 204.9C464.8 203.8 464.8 203.8 472.4 209.4C477.4 213.1 479.7 215.5 479.4 216.5C478.4 219.1 469.9 225.3 464.2 227.6L458.6 229.9L462.6 230.2L466.5 230.5L469.2 241.3C471.7 251.0 476.9 262.8 480.4 266.3C481.1 267.0 482.9 269.6 484.4 272.3C487.1 276.9 487.2 277.1 485.6 281.0C484.7 283.2 484.4 285.0 484.9 285.0C486.1 285.0 492.0 277.6 492.0 276.2C492.0 275.6 489.8 271.9 487.2 267.8C479.3 255.9 479.5 257.7 483.9 244.3C486.0 237.7 488.0 231.5 488.3 230.4C488.5 229.4 488.8 232.9 488.9 238.2C488.9 243.6 489.5 248.2 490.0 248.5C490.6 248.9 492.8 247.7 495.0 246.0C497.9 243.7 499.1 243.2 499.4 244.2C499.7 244.9 500.0 253.0 500.2 262.1C500.5 277.5 500.4 278.6 498.8 278.2C497.3 277.8 497.0 278.5 497.0 282.0C497.0 288.7 492.2 295.5 481.9 303.2C479.8 304.9 479.7 305.0 481.6 305.0C482.6 305.0 485.3 304.1 487.4 302.9C489.5 301.8 491.4 301.0 491.6 301.2C491.8 301.4 489.9 304.0 487.5 307.0C483.9 311.3 483.0 313.3 482.8 316.9C482.5 321.2 482.4 321.3 481.2 319.3C480.5 318.1 479.7 314.4 479.3 311.0C478.7 305.2 478.6 305.0 475.9 305.0C473.4 305.0 468.4 303.5 462.5 301.0C452.3 296.6 450.8 296.7 455.9 301.7C458.3 304.1 458.9 305.9 460.4 315.0C462.8 330.5 463.4 329.3 452.9 330.5L447.2 331.2L446.5 328.1C446.1 326.4 444.5 323.9 442.7 322.6C439.7 320.3 439.4 319.4 438.5 311.4L437.5 302.7L432.2 301.4C429.3 300.6 425.6 299.3 424.0 298.5C418.9 295.9 418.7 296.6 419.1 316.9L419.5 335.5L415.5 336.1C409.2 337.2 408.8 336.1 409.2 319.0C409.5 306.0 409.8 304.1 411.9 300.6C414.0 296.9 415.4 288.7 414.2 286.6C414.0 286.2 411.4 290.0 408.6 295.1L403.5 304.5L403.7 321.2C404.0 339.8 404.5 338.5 396.0 339.6C389.7 340.4 387.0 338.5 387.0 333.1C387.0 329.2 384.2 323.3 379.8 317.8C377.7 315.2 376.5 311.5 374.5 302.1C370.0 280.8 368.1 279.1 370.0 298.2C371.2 310.5 373.9 318.8 377.5 321.6C379.6 323.2 381.0 327.6 381.0 332.4C381.0 335.1 381.6 337.2 382.5 338.0C385.8 340.7 383.7 341.7 364.9 346.4C347.4 350.8 344.2 351.3 328.6 352.1C319.2 352.5 311.2 352.6 310.9 352.2C309.6 350.8 308.1 345.0 309.0 345.0C309.5 345.0 311.1 342.8 312.4 340.2C315.0 335.1 319.1 331.0 325.2 327.2C327.2 326.0 329.5 323.5 330.4 321.6C331.4 319.5 333.4 317.6 335.7 316.5C337.8 315.5 341.6 313.2 344.2 311.4C346.8 309.6 350.6 307.4 352.7 306.5C356.5 304.9 358.0 303.5 358.0 301.2C358.0 300.2 357.5 300.2 355.9 301.0C353.2 302.5 352.7 301.9 354.0 298.6C355.6 294.2 355.2 285.8 353.1 281.7C351.2 278.0 351.5 276.9 353.8 279.2C355.8 281.2 355.3 269.2 353.1 262.4C348.3 247.2 348.1 243.0 351.8 243.0C354.7 243.0 358.0 238.8 358.0 235.0L358.0 231.7L362.6 232.4C366.9 233.0 367.1 232.9 366.4 230.7C366.1 229.5 365.1 228.1 364.4 227.7C363.5 227.2 363.0 225.1 363.0 222.3C363.0 218.9 362.4 217.0 360.5 214.8C359.1 213.2 358.0 211.2 358.0 210.3C358.0 209.3 357.4 208.9 356.0 209.3C354.6 209.7 354.0 209.3 354.0 208.0C354.0 207.0 353.3 205.7 352.5 205.0C351.3 204.0 350.9 204.2 350.2 206.1L349.3 208.4L348.1 206.2C346.8 203.7 344.5 203.3 343.6 205.5C343.3 206.3 342.5 207.0 341.7 207.0C341.0 207.0 339.3 208.1 338.1 209.4C336.2 211.4 336.0 212.2 336.9 213.9C337.9 215.7 337.4 216.3 332.3 219.8C321.2 227.3 315.1 235.9 310.4 250.5C309.2 254.4 308.2 256.5 308.1 255.1C308.0 252.5 308.5 252.5 298.6 255.9C291.4 258.4 264.5 258.8 257.5 256.5C255.3 255.8 254.3 255.2 255.2 255.1C257.9 254.9 257.4 253.6 252.8 249.1C247.6 244.2 243.7 242.2 234.5 239.9C230.4 238.9 228.6 238.2 230.2 238.1C231.8 238.0 233.0 237.6 233.0 237.0C233.0 235.4 222.8 230.1 218.3 229.4C212.5 228.5 211.8 229.0 213.5 232.4C214.3 233.9 215.0 235.9 215.0 236.6C215.0 237.4 216.1 240.8 217.5 244.3C220.4 251.3 221.3 257.2 221.2 268.0C221.1 272.1 221.4 275.7 221.8 276.0C223.4 277.2 227.0 285.9 228.5 292.0C229.4 295.6 230.5 298.9 231.0 299.4C234.0 302.4 230.9 302.7 224.9 300.0C218.9 297.3 216.8 297.5 220.3 300.4L223.1 302.7L221.1 306.1C217.3 312.4 217.0 313.8 218.1 319.3C220.1 329.5 222.3 337.0 223.6 338.1C224.4 338.7 225.0 339.8 225.0 340.5C225.0 342.9 237.7 355.3 239.4 354.7C241.9 353.7 241.3 352.5 236.0 347.3C233.3 344.7 231.0 341.8 231.0 340.9C231.0 340.0 230.1 338.5 229.1 337.6C228.1 336.6 227.0 334.4 226.7 332.7C226.5 330.9 225.5 325.9 224.5 321.6C222.9 314.3 222.9 313.4 224.4 310.3C225.3 308.5 226.6 306.7 227.4 306.4C229.8 305.5 238.6 310.7 242.0 315.0C246.9 321.1 257.5 328.8 263.7 330.6C268.4 332.0 269.0 332.5 269.0 334.8C269.1 338.8 275.2 346.5 279.9 348.6C282.3 349.7 284.0 351.1 284.0 352.1C284.0 354.0 276.5 354.6 244.0 355.5C227.9 355.9 224.6 355.7 218.7 354.1Z"
    private const val pigTailD = "M139.6 205.8C138.2 202.9 137.0 199.8 137.0 198.8C137.0 197.8 135.8 196.3 134.2 195.3C126.9 190.8 123.2 185.5 122.8 178.8C122.6 174.4 123.1 173.6 125.9 174.5C127.2 174.9 128.3 176.5 129.0 179.0C129.6 181.2 131.1 184.2 132.4 185.7L134.7 188.4L136.8 184.5C140.3 177.6 145.8 174.2 150.5 176.0L153.0 177.0L153.0 194.0L153.0 211.0L147.6 211.0L142.2 211.0L139.6 205.8Z"
    private const val chickBodyD = "M282.4 371.3C284.2 366.8 285.0 360.4 284.4 355.6C283.8 350.6 283.5 350.2 279.8 348.5C275.2 346.5 269.1 338.7 269.0 334.8C269.0 332.5 268.4 332.0 263.7 330.6C257.5 328.8 247.2 321.3 241.9 314.9C239.7 312.2 236.1 309.5 233.0 308.0L227.8 305.6L225.9 307.9C224.4 309.7 223.5 310.1 222.0 309.4C220.1 308.6 220.1 308.3 221.5 305.6C223.0 302.7 223.0 302.5 220.3 300.4C216.8 297.5 218.9 297.3 224.9 300.0C230.9 302.7 234.0 302.4 231.0 299.4C230.5 298.9 229.4 295.6 228.5 292.0C227.0 285.9 223.4 277.2 221.8 276.0C221.4 275.7 221.1 272.1 221.2 268.0C221.3 257.2 220.4 251.3 217.5 244.3C216.1 240.8 215.0 237.4 215.0 236.6C215.0 235.9 214.3 233.9 213.5 232.4C211.8 229.0 212.5 228.5 218.3 229.4C222.8 230.1 233.0 235.4 233.0 237.0C233.0 237.6 231.8 238.0 230.2 238.1C228.6 238.2 230.4 238.9 234.5 239.9C243.7 242.2 247.6 244.2 252.8 249.1C257.4 253.6 257.9 254.9 255.2 255.1C254.3 255.2 255.3 255.8 257.5 256.5C264.5 258.8 291.4 258.4 298.6 255.9C308.5 252.5 308.0 252.5 308.1 255.1C308.2 256.4 309.2 254.3 310.5 250.4C313.6 240.5 318.3 232.1 323.6 226.9L328.0 222.6L328.0 230.8L328.0 239.0L342.7 239.0C357.2 239.0 357.3 239.0 355.5 241.0C354.5 242.1 352.8 243.0 351.8 243.0C348.0 243.0 348.3 247.2 353.1 262.4C355.3 269.2 355.8 281.2 353.8 279.2C351.5 276.9 351.2 278.0 353.1 281.7C355.2 285.8 355.6 294.2 354.0 298.6C352.7 301.9 353.2 302.5 355.9 301.0C357.5 300.2 358.0 300.2 358.0 301.2C358.0 303.5 356.5 304.9 352.7 306.5C350.6 307.4 346.8 309.6 344.2 311.4C341.6 313.2 337.8 315.5 335.7 316.5C333.4 317.6 331.4 319.5 330.4 321.6C329.5 323.5 327.2 326.0 325.2 327.2C319.1 331.0 315.0 335.1 312.4 340.2C311.1 342.8 309.6 345.0 309.1 345.0C308.3 345.0 312.3 359.6 313.3 360.6C313.5 360.8 318.6 359.4 324.6 357.5C330.6 355.6 335.6 354.0 335.8 354.0C335.9 354.0 336.0 358.3 336.0 363.5L336.0 373.0L308.9 373.0C284.0 373.0 281.8 372.9 282.4 371.3ZM300.6 365.4C309.5 362.2 309.7 361.2 303.3 350.8C300.4 346.0 300.4 346.1 304.5 340.9C306.4 338.5 308.0 335.9 308.0 335.1C308.0 332.9 300.2 341.0 298.5 344.8C297.6 346.9 295.8 348.6 293.7 349.5C290.5 350.8 290.3 351.3 289.7 356.9C289.0 363.1 290.1 368.0 292.1 368.0C292.7 368.0 296.5 366.8 300.6 365.4ZM205.0 289.0C205.0 286.5 207.1 282.0 208.2 282.0C208.7 282.0 208.8 283.0 208.4 284.2C206.3 291.0 205.0 292.9 205.0 289.0Z"
    private const val chickHeadD = "M318.0 243.0L318.0 233.0L322.2 228.3C324.6 225.8 329.1 222.0 332.3 219.8C337.4 216.3 337.9 215.7 336.9 213.9C336.0 212.2 336.2 211.4 338.1 209.4C339.3 208.1 341.0 207.0 341.7 207.0C342.5 207.0 343.3 206.3 343.6 205.5C344.5 203.3 346.8 203.7 348.1 206.2L349.3 208.4L350.2 206.1C350.9 204.2 351.3 204.0 352.5 205.0C353.3 205.7 354.0 207.0 354.0 208.0C354.0 209.3 354.6 209.7 356.0 209.3C357.4 208.9 358.0 209.3 358.0 210.3C358.0 211.2 359.1 213.2 360.5 214.8C362.4 217.0 363.0 218.9 363.0 222.3C363.0 225.1 363.5 227.2 364.4 227.7C365.1 228.1 366.1 229.5 366.4 230.7C367.1 232.9 366.9 233.0 362.6 232.4L358.0 231.7L358.0 235.2C358.0 238.9 355.1 242.5 351.5 243.2C349.8 243.5 349.5 244.3 349.7 248.3L349.8 253.0L333.9 253.0L318.0 253.0L318.0 243.0Z"
    private const val tree1D = "M548.0 324.5C548.0 322.0 548.1 322.0 555.9 322.0L563.8 322.0L564.9 317.0C566.4 310.1 566.4 310.3 562.8 309.7C554.8 308.3 552.4 307.7 551.2 306.8C549.2 305.1 549.8 301.3 552.6 299.1C554.7 297.4 555.1 296.6 554.5 294.0C554.0 291.6 554.4 290.3 556.4 287.9C559.3 284.5 559.4 284.2 558.0 280.5C557.2 278.3 557.4 277.5 559.5 275.6C560.9 274.3 562.0 272.3 562.0 271.0C562.0 267.3 566.1 261.0 568.4 261.0C571.1 261.1 575.3 267.6 574.6 270.5C574.2 272.0 574.9 273.5 577.0 275.5C579.3 277.7 579.7 278.7 579.0 280.1C577.4 283.0 577.9 285.2 580.7 288.2C583.1 290.7 583.2 291.2 582.1 293.6C581.0 296.1 581.2 296.6 583.9 299.1C587.2 302.0 587.3 302.4 586.1 305.4C585.4 307.3 578.1 309.9 573.1 310.0C570.9 310.0 570.8 310.3 571.4 313.8C571.7 315.8 572.0 318.5 572.0 319.8C572.0 321.9 572.3 322.0 581.0 322.0C589.9 322.0 590.0 322.0 590.0 324.5L590.0 327.0L569.0 327.0L548.0 327.0L548.0 324.5Z"
    private const val tree2D = "M590.0 324.5L590.0 322.0L600.5 322.0C609.8 322.0 611.0 321.8 611.1 320.2C611.1 319.3 611.5 315.9 611.9 312.7C612.7 305.9 612.9 306.0 601.9 303.9C594.2 302.5 592.0 300.8 592.0 296.4C592.0 293.9 592.8 292.6 595.6 290.3C599.2 287.4 599.2 287.3 597.9 283.7C596.6 280.1 596.7 279.9 600.4 276.1L604.2 272.2L602.9 267.0L601.6 261.7L604.9 258.9C607.9 256.4 608.2 255.8 607.6 252.6C607.0 249.7 607.3 248.7 609.0 247.3C610.2 246.3 611.8 244.0 612.5 242.2C614.2 238.4 618.4 237.6 619.5 241.0C619.9 242.1 621.3 244.4 622.7 246.0C624.7 248.4 625.1 249.7 624.6 252.4C624.0 255.4 624.3 256.0 627.6 258.5C631.4 261.4 631.4 261.4 629.4 269.3C628.8 271.7 629.3 272.8 632.6 276.1C636.3 279.9 636.4 280.1 635.1 283.6C633.8 287.1 633.9 287.3 637.4 290.9C644.3 297.9 641.5 302.6 629.1 304.5C624.5 305.3 620.6 306.0 620.5 306.2C620.0 306.7 621.9 320.9 622.5 322.1C622.9 322.6 625.3 323.0 627.9 323.0C635.9 323.0 642.0 324.1 642.0 325.6C642.0 326.8 637.3 327.0 616.0 327.0L590.0 327.0L590.0 324.5Z"

    private fun path(d: String, evenOdd: Boolean): Path =
        PathParser().parsePathString(d).toPath().apply { fillType = if (evenOdd) PathFillType.EvenOdd else PathFillType.NonZero }

    // Hình nào bên iPhone tô eoFill thì ở đây đặt EvenOdd (cánh đồng, thân bò, đầu bò, lợn, thân gà, đầu gà).
    val field: Path by lazy { path(fieldD, true) }
    val cowBody: Path by lazy { path(cowBodyD, true) }
    val cowHead: Path by lazy { path(cowHeadD, true) }
    val pig: Path by lazy { path(pigD, true) }
    val pigTail: Path by lazy { path(pigTailD, false) }
    val chickBody: Path by lazy { path(chickBodyD, true) }
    val chickHead: Path by lazy { path(chickHeadD, true) }
    val tree1: Path by lazy { path(tree1D, false) }
    val tree2: Path by lazy { path(tree2D, false) }

    /** Màu logo: xanh lá nhạt bên trái → đậm bên phải (khung 670×640). */
    val shading: Brush = Brush.linearGradient(
        0f to Color(0xFF93C24C), 0.55f to Color(0xFF5F9642), 1f to Color(0xFF2E6A37),
        start = Offset.Zero, end = Offset(width, 0f),
    )
    val pigWhite = Color(0xFFF4F9EF)
}

/** Giây trôi từ lúc hiện ra (đứng yên khi tắt hiệu ứng). Mỗi khung hình đổi một lần; chỉ phần vẽ đọc giá trị này. */
@Composable fun rememberSeconds(still: Boolean): State<Double> {
    val t = remember { mutableDoubleStateOf(0.0) }
    LaunchedEffect(still) {
        if (still) return@LaunchedEffect
        val base = t.doubleValue
        var start = -1L
        while (true) withFrameNanos { n -> if (start < 0) start = n; t.doubleValue = base + (n - start) / 1e9 }
    }
    return t
}

private class Bloom(val light: Long, val dark: Long, val lightAlpha: Double, val darkAlpha: Double, val x: Double, val y: Double, val r: Double, val period: Double)
// màu sáng, màu tối, độ đậm sáng, độ đậm tối, tâm x, tâm y, bán kính (theo chiều rộng), chu kỳ (giây)
private val Blooms = listOf(
    Bloom(0xFFFFF1C2, 0xFF2A4A1C, 0.75, 0.45, 0.82, 0.08, 0.95, 19.0),
    Bloom(0xFFCDEBB0, 0xFF1D4B30, 0.70, 0.55, 0.12, 0.55, 0.85, 23.0),
    Bloom(0xFFE3F5D2, 0xFF173D28, 0.65, 0.40, 0.70, 0.95, 0.90, 16.0),
)

/** Nền màn vào (EntryBackdrop): sáng trắng xanh rất nhạt, ba quầng sáng trôi chậm; tối xanh đêm dịu. */
@Composable fun EntryBackdrop(modifier: Modifier = Modifier) {
    val still = reduceMotion()
    val time = rememberSeconds(still)
    val dark = Theme.dark
    Canvas(modifier.fillMaxSize().clearAndSetSemantics { }) {
        val t = if (still) 0.0 else time.value
        val top = Color(if (dark) 0xFF10241A else 0xFFF8FCF4)
        val bottom = Color(if (dark) 0xFF08130D else 0xFFE6F2DD)
        drawRect(Brush.verticalGradient(listOf(top, bottom)))
        val w = size.width.toDouble(); val h = size.height.toDouble()
        Blooms.forEachIndexed { i, b ->
            val ph = t / b.period * 2 * PI + i * 1.7
            val c = Offset((w * (b.x + 0.07 * sin(ph))).toFloat(), (h * (b.y + 0.04 * cos(ph * 0.8))).toFloat())
            val r = (w * b.r * (1 + 0.06 * sin(ph * 1.3))).toFloat()
            val col = Color(if (dark) b.dark else b.light).copy(alpha = (if (dark) b.darkAlpha else b.lightAlpha).toFloat())
            if (r > 0f) drawCircle(Brush.radialGradient(listOf(col, col.copy(alpha = 0f)), center = c, radius = r), r, c)
        }
    }
}

/** Linh vật MEGATECH (MegatechMascot.swift): chính logo, từng con cử động; phản ứng theo ô đang gõ. */
@Composable fun MegatechMascot(mood: MascotMood, gaze: Pair<Float, Float>, modifier: Modifier = Modifier) {
    val still = reduceMotion()
    val time = rememberSeconds(still)
    val motion = remember { MascotMotion() }
    Canvas(modifier.aspectRatio(MascotMotion.BOX_W / MascotMotion.BOX_H).clearAndSetSemantics { }) {
        motion.draw(this, time.value, mood, gaze, still)
    }
}

/** Linh vật nảy lên khi hiện (den-pop 0,8 giây: từ thấp 46 và nhỏ 90% bật lên quá đà rồi về chỗ). */
@Composable fun PoppingMascot(mood: MascotMood, gaze: Pair<Float, Float>, width: Dp, modifier: Modifier = Modifier) {
    val still = reduceMotion()
    val pop = remember { Animatable(if (still) 1f else 0f) }
    LaunchedEffect(Unit) { if (!still) pop.animateTo(1f, tween(800, easing = CubicBezierEasing(0.2f, 0.9f, 0.25f, 1.25f))) }
    Box(modifier.width(width).graphicsLayer {
        val p = pop.value
        alpha = p.coerceIn(0f, 1f)
        translationY = (1f - p) * 46.dp.toPx()
        val s = 0.9f + 0.1f * p
        scaleX = s; scaleY = s
        transformOrigin = TransformOrigin(0.5f, 1f)
    }) { MegatechMascot(mood, gaze) }
}

/** Trạng thái chuyển động của linh vật giữa các khung hình (đổi tâm trạng, ánh mắt đuổi theo). */
class MascotMotion {
    companion object {
        // viewBox của linh vật trên web: -20 -30 710 690.
        const val BOX_X = -20f
        const val BOX_Y = -30f
        const val BOX_W = 710f
        const val BOX_H = 690f
        private val ink = Color(0xFF10261A)
        private val windColor = Color(0xFFEFFFC4)
        private val sparks = listOf(Offset(120f, 40f), Offset(330f, 150f), Offset(560f, 10f), Offset(640f, 230f))
        private val sway = listOf(0.0 to -2.5, 0.5 to 2.5, 1.0 to -2.5)
        private val breath = listOf(0.0 to 1.0, 0.5 to 1.012, 1.0 to 1.0)
        private val bump = listOf(0.0 to 0.0, 0.5 to 1.0, 1.0 to 0.0)
    }
    private enum class Who { Cow, Pig, Chick }
    private var mood = MascotMood.Idle
    private var prev = MascotMood.Idle
    private var moodAt = 0.0
    private var fromNod = 0.0
    private var fromPeck = 0.0
    private var lookX = 0.0
    private var lookY = 0.0
    private var lastT: Double? = null
    private var still = false

    fun draw(s: DrawScope, now: Double, new: MascotMood, gaze: Pair<Float, Float>, still: Boolean) {
        this.still = still
        if (new != mood) { fromNod = nod(now); fromPeck = peck(now); prev = mood; mood = new; moodAt = now }
        val t = if (still) 0.0 else now
        val m = if (still) 100.0 else now - moodAt
        // Ánh mắt đuổi theo điểm nhìn (như transition .18s trên web).
        val gx = gaze.first.toDouble().coerceIn(-1.0, 1.0)
        val gy = gaze.second.toDouble().coerceIn(-1.0, 1.0)
        val dt = lastT?.let { (now - it).coerceIn(0.0, 0.1) } ?: 1.0
        lastT = now
        val k = if (still) 1.0 else 1 - exp(-dt / 0.09)
        lookX += (gx - lookX) * k
        lookY += (gy - lookY) * k
        with(s) {
            val sc = minOf(size.width / BOX_W, size.height / BOX_H)
            translate((size.width - BOX_W * sc) / 2, (size.height - BOX_H * sc) / 2) {
                scale(sc, sc, pivot = Offset.Zero) {
                    translate(-BOX_X, -BOX_Y) { scene(t, m, now) }
                }
            }
        }
    }

    private fun DrawScope.scene(t: Double, m: Double, now: Double) {
        // Đồng ruộng + gió sáng lướt qua.
        drawPath(LogoArt.field, LogoArt.shading)
        if (!still) Motion.loop(t, 4.5)?.let { u ->
            clipPath(LogoArt.field) {
                translate((-80 + 1380 * u).toFloat(), 0f) {
                    // clipPath lưu và trả lại trạng thái canvas nên nghiêng ở đây không lan ra ngoài.
                    drawContext.canvas.skew(-28f, 0f)
                    val wind = Brush.horizontalGradient(0f to windColor.copy(alpha = 0f), 0.5f to windColor.copy(alpha = 0.42f), 1f to windColor.copy(alpha = 0f), startX = -260f, endX = -60f)
                    drawRect(wind, Offset(-260f, 280f), Size(200f, 380f))
                }
            }
        }
        // Cây thông đung đưa quanh gốc.
        val sway1 = if (still) 0.0 else Motion.keyframes(Motion.loop(t, 5.0) ?: 0.0, sway, Motion::cssEaseInOut)
        val sway2 = if (still) 0.0 else Motion.loop(t, 6.2, 0.7)?.let { Motion.keyframes(1 - it, sway, Motion::cssEaseInOut) } ?: 0.0
        rotate(sway1.toFloat(), Offset(568f, 326f)) { drawPath(LogoArt.tree1, LogoArt.shading) }
        rotate(sway2.toFloat(), Offset(617f, 326f)) { drawPath(LogoArt.tree2, LogoArt.shading) }

        // Buồn: bò và gà lắc sang hai bên một lần.
        var shake = 0.0
        if (mood == MascotMood.Sad) Motion.pass(m, 0.5)?.let { u ->
            shake = Motion.keyframes(u, listOf(0.0 to 0.0, 0.2 to -8.0, 0.4 to 8.0, 0.6 to -8.0, 0.8 to 8.0, 1.0 to 0.0), Motion::cssEaseInOut)
        }

        // Bò: thân thở, đầu gật / quay theo.
        translate(shake.toFloat(), 0f) {
            val breathe = if (still) 1.0 else Motion.keyframes(Motion.loop(t, 4.2) ?: 0.0, breath, Motion::cssEaseInOut)
            scale(1f, breathe.toFloat(), Offset(300f, 335f)) { drawPath(LogoArt.cowBody, LogoArt.shading) }
            var head = 5 * lookX + nod(now)
            if (mood == MascotMood.Idle && !still) Motion.loop(m, 7.0)?.let { u ->
                head += Motion.keyframes(u, listOf(0.0 to 0.0, 0.4 to 0.0, 0.48 to 5.0, 0.56 to -1.0, 0.62 to 0.0, 1.0 to 0.0), Motion::cssEaseInOut)
            }
            if (mood == MascotMood.Happy) Motion.pass(m, 0.6, count = 2.0)?.let { u -> head += Motion.keyframes(u, listOf(0.0 to 0.0, 0.5 to 9.0, 1.0 to 0.0), Motion::cssEaseInOut) }
            rotate(head.toFloat(), Offset(548f, 128f)) {
                drawPath(LogoArt.cowHead, LogoArt.shading)
                eye(Offset(602f, 92f), 9f, true, Who.Cow, t, m)
            }
        }

        // Lợn: phần trắng của logo; thở (vui thì nảy), đuôi ngoáy, má hồng khi vui.
        var pigDy = 0f
        var pigScale = 1f
        if (mood == MascotMood.Happy) {
            Motion.pass(m, 0.5, 0.12, 3.0)?.let { u -> pigDy = (-14 * Motion.keyframes(u, bump, Motion::cssEaseInOut)).toFloat() }
        } else if (!still) {
            Motion.loop(t, 3.6, 0.8)?.let { u -> pigScale = Motion.keyframes(u, breath, Motion::cssEaseInOut).toFloat() }
        }
        translate(0f, pigDy) {
            scale(1f, pigScale, Offset(320f, 345f)) {
                drawPath(LogoArt.pig, LogoArt.pigWhite)
                drawPath(LogoArt.pig, LogoArt.pigWhite, style = Stroke(5f, join = StrokeJoin.Round))
                val tailFrames = listOf(0.0 to 0.0, 0.7 to 0.0, 0.76 to -18.0, 0.82 to 14.0, 0.88 to -10.0, 0.94 to 6.0, 1.0 to 0.0)
                val tail = if (still) 0.0 else Motion.keyframes(Motion.loop(t, if (mood == MascotMood.Happy) 0.5 else 3.2) ?: 0.0, tailFrames, Motion::cssEaseInOut)
                rotate(tail.toFloat(), Offset(152f, 202f)) { drawPath(LogoArt.pigTail, LogoArt.pigWhite) }
                eye(Offset(474f, 236f), 6f, false, Who.Pig, t, m)
                val blush = fade(if (prev == MascotMood.Happy) 1.0 else 0.0, if (mood == MascotMood.Happy) 1.0 else 0.0, m, 0.3)
                if (blush > 0.01) drawOval(Color(0xFFF6A5A0), Offset(458f, 255f), Size(24f, 14f), alpha = blush.toFloat())
            }
        }

        // Gà: thân (vui thì nhảy, buồn thì lắc); đầu mổ thóc, quay theo, rúc đầu khi nhắm.
        var jump = 0.0
        if (mood == MascotMood.Happy) Motion.pass(m, 0.5, count = 3.0)?.let { u -> jump = Motion.keyframes(u, bump, Motion::cssEaseInOut) }
        translate(shake.toFloat(), (-34 * jump).toFloat()) {
            rotate((-4 * jump).toFloat(), Offset(305f, 372f)) {
                drawPath(LogoArt.chickBody, LogoArt.shading)
                var beak = 7 * lookX + peck(now)
                if (mood == MascotMood.Idle && !still) Motion.loop(m, 5.5, 1.4)?.let { u ->
                    beak += Motion.keyframes(u, listOf(0.0 to 0.0, 0.62 to 0.0, 0.68 to 38.0, 0.71 to 26.0, 0.74 to 40.0, 0.8 to 0.0, 1.0 to 0.0), Motion::cssEaseInOut)
                }
                rotate(beak.toFloat(), Offset(336f, 252f)) {
                    drawPath(LogoArt.chickHead, LogoArt.shading)
                    eye(Offset(352f, 222f), 5.2f, true, Who.Chick, t, m)
                }
            }
        }

        // Lấp lánh khi vào được.
        if (mood == MascotMood.Happy) sparks.forEachIndexed { i, p ->
            val u = Motion.pass(m, 0.9, i * 0.12, 2.0) ?: return@forEachIndexed
            val op = Motion.keyframes(u, listOf(0.0 to 0.0, 0.4 to 1.0, 1.0 to 0.0), Motion::cssEaseOut)
            val sc = Motion.keyframes(u, listOf(0.0 to 0.2, 0.4 to 1.1, 1.0 to 0.4), Motion::cssEaseOut)
            val rot = Motion.keyframes(u, listOf(0.0 to 0.0, 0.4 to 45.0, 1.0 to 90.0), Motion::cssEaseOut)
            rotate(rot.toFloat(), p) { scale(sc.toFloat(), sc.toFloat(), p) { drawPath(star(p), windColor, alpha = op.toFloat()) } }
        }
    }

    /** Góc cúi đầu của bò theo tâm trạng (chuyển .45s, hơi nảy). */
    private fun nod(now: Double): Double {
        val target = when (mood) { MascotMood.Cover, MascotMood.Peek -> 7.0; MascotMood.Sad -> 10.0; else -> 0.0 }
        return ease(fromNod, target, now, 0.45)
    }
    /** Góc rúc đầu của gà theo tâm trạng (chuyển .35s). */
    private fun peck(now: Double): Double {
        val target = when (mood) { MascotMood.Cover, MascotMood.Peek -> 22.0; MascotMood.Sad -> 20.0; else -> 0.0 }
        return ease(fromPeck, target, now, 0.35)
    }
    private fun ease(a: Double, b: Double, now: Double, dur: Double): Double {
        if (still) return b
        val x = Motion.clamp((now - moodAt) / dur)
        return a + (b - a) * Motion.bezier(0.3, 1.4, 0.5, 1.0, x)
    }
    private fun fade(a: Double, b: Double, m: Double, dur: Double): Double = if (still) b else a + (b - a) * Motion.clamp(m / dur)

    /** Mắt: lòng trắng + con ngươi nhìn theo, chớp mắt; nhắm thành vệt cong, vui thành mắt cười. */
    private fun DrawScope.eye(p: Offset, r: Float, white: Boolean, who: Who, t: Double, m: Double) {
        fun state(md: MascotMood): Triple<Double, Double, Double> = when (md) {
            MascotMood.Cover -> Triple(0.0, 1.0, 0.0)
            MascotMood.Peek -> if (who == Who.Cow) Triple(1.0, 0.0, 0.0) else Triple(0.0, 1.0, 0.0)
            MascotMood.Happy -> Triple(0.0, 0.0, 1.0)
            else -> Triple(1.0, 0.0, 0.0)
        }
        val a = state(prev)
        val b = state(mood)
        val open = fade(a.first, b.first, m, 0.15)
        val shut = fade(a.second, b.second, m, 0.15)
        val joy = fade(a.third, b.third, m, 0.15)
        // Hé mắt khi hiện mật khẩu: mắt bò dẹt lại, không chớp.
        val peeking = who == Who.Cow && mood == MascotMood.Peek
        scale(1f, if (peeking) 0.55f else 1f, p) {
            var blink = 1.0
            if (!peeking && !still) {
                val period = when (who) { Who.Cow -> 5.5; Who.Chick -> 4.3; Who.Pig -> 6.1 }
                val delay = when (who) { Who.Cow -> 0.0; Who.Chick -> 1.1; Who.Pig -> 2.3 }
                Motion.loop(t, period, delay)?.let { u -> blink = Motion.keyframes(u, listOf(0.0 to 1.0, 0.94 to 1.0, 0.97 to 0.1, 1.0 to 1.0), Motion::cssEase) }
            }
            if (open > 0.01) scale(1f, blink.toFloat(), p) {
                val o = open.toFloat()
                if (white) drawCircle(LogoArt.pigWhite, r, p, alpha = o)
                val q = Offset(p.x + (4.5 * lookX).toFloat(), p.y + (3.5 * lookY).toFloat())
                drawCircle(ink, r * (if (white) 0.58f else 0.8f), q, alpha = o)
                drawCircle(Color.White, r * 0.2f, Offset(q.x - r * 0.22f, q.y - r * 0.26f), alpha = o)
            }
            val line = Stroke(3.2f, cap = StrokeCap.Round)
            if (shut > 0.01) {
                val path = Path().apply { moveTo(p.x - r, p.y); quadraticTo(p.x, p.y + r * 0.9f, p.x + r, p.y) }
                drawPath(path, ink, alpha = shut.toFloat(), style = line)
            }
            if (joy > 0.01) {
                val path = Path().apply { moveTo(p.x - r, p.y + r * 0.3f); quadraticTo(p.x, p.y - r, p.x + r, p.y + r * 0.3f) }
                drawPath(path, ink, alpha = joy.toFloat(), style = line)
            }
        }
    }

    /** Ngôi sao bốn cánh quanh điểm p. */
    private fun star(p: Offset): Path = Path().apply {
        val pts = listOf(0f to -16f, 4f to -4f, 16f to 0f, 4f to 4f, 0f to 16f, -4f to 4f, -16f to 0f, -4f to -4f)
        pts.forEachIndexed { i, d -> if (i == 0) moveTo(p.x + d.first, p.y + d.second) else lineTo(p.x + d.first, p.y + d.second) }
        close()
    }
}

/** Độ lệch ngang khi thẻ rung (CardShake): 7 · sin(f·4π) · (1 − f), f là phần lẻ của pha. */
fun cardShakeX(phase: Float): Float {
    val f = phase - floor(phase)
    return (7 * sin(f * PI * 4) * (1 - f)).toFloat()
}

/** Rung thẻ khi sai: mỗi lần `shakes` tăng, pha chạy 0 → 1 trong 0,45 giây. Trả về độ lệch ngang (dp). */
@Composable fun rememberShake(shakes: Int): State<Float> {
    val a = remember { Animatable(0f) }
    val still = reduceMotion()
    LaunchedEffect(shakes) {
        if (shakes == 0 || still) return@LaunchedEffect
        a.snapTo(0f)
        a.animateTo(0.999f, tween(450, easing = LinearEasing))
    }
    return remember { derivedStateOf { cardShakeX(a.value) } }
}

/** Khoảng trên cho linh vật đứng trên mép thẻ (LoginShell): (khoảng trên, bề ngang linh vật, lề trên trong thẻ), theo dp. */
fun loginTopSpace(screenHeightDp: Float): Triple<Float, Float, Float> {
    val top = minOf(156f, maxOf(88f, screenHeightDp * 0.19f))
    return Triple(top, Math.round(top * (230f / 176f)).toFloat(), Math.round(top * (62f / 176f)).toFloat())
}
